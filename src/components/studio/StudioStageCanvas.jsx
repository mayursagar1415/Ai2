import React, { useEffect, useRef, useState } from 'react';
import {
  Application,
  Assets,
  ColorMatrixFilter,
  Container,
  Graphics,
  Sprite,
  Text,
  Texture,
} from 'pixi.js';
import { STAGE_HEIGHT, STAGE_WIDTH, useStudio } from '../../context/StudioContext';
import {
  applyTimelineAtTime,
  loadCharacterRig,
  loadPresetAnimation,
  normalizeAnimationForSpine42,
  refreshSpineMesh,
} from '../../utils/spineIkHelpers';

const toProxy = (url) => (url && url.startsWith('http') ? `/cdn-proxy/${url}` : url);

function getInterpolatedPose(layer, time) {
  const start = layer.startTime ?? 0;
  const dur = Math.max(0.001, layer.duration ?? 10);
  if (!layer.pathEnabled || !layer.endPose) {
    return {
      x: layer.x ?? STAGE_WIDTH / 2,
      y: layer.y ?? STAGE_HEIGHT / 2,
      scale: layer.scale ?? layer.scaleX ?? 1,
      rotation: layer.rotation ?? 0,
    };
  }
  const t = Math.min(1, Math.max(0, (time - start) / dur));
  const sx = layer.x ?? STAGE_WIDTH / 2;
  const sy = layer.y ?? STAGE_HEIGHT / 2;
  const ss = layer.scale ?? layer.scaleX ?? 1;
  const sr = layer.rotation ?? 0;
  const ex = layer.endPose.x ?? sx;
  const ey = layer.endPose.y ?? sy;
  const es = layer.endPose.scale ?? ss;
  const er = layer.endPose.rotation ?? sr;
  return {
    x: sx + (ex - sx) * t,
    y: sy + (ey - sy) * t,
    scale: ss + (es - ss) * t,
    rotation: sr + (er - sr) * t,
  };
}

export const StudioStageCanvas = () => {
  const {
    stageCanvasRef,
    currentScene,
    selectedLayerId,
    setSelectedLayerId,
    updateLayer,
    time,
    stageZoom,
    openIkEditorForLayer,
    structures,
    isPlaying,
  } = useStudio();

  const hostRef = useRef(null);
  const appRef = useRef(null);
  const [appReady, setAppReady] = useState(false);
  const [renderTick, setRenderTick] = useState(0);

  const layerObjectsRef = useRef(new Map());
  const ghostContainerRef = useRef(null);
  const ghostKeyRef = useRef('');
  const overlayGraphicsRef = useRef(null);
  const handleBoundsRef = useRef(null); // { x, y, width, height, cx, cy, rotHandle: {x,y}, corners: [{x,y}] }
  const dragRef = useRef(null);

  const layers = currentScene?.layers || [];
  const bgColor = currentScene?.backgroundColor || '#ffffff';

  // Init Pixi Application once
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    let cancelled = false;
    const app = new Application();

    (async () => {
      await app.init({
        width: STAGE_WIDTH,
        height: STAGE_HEIGHT,
        backgroundColor: bgColor,
        antialias: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2) * 2,
        autoDensity: false,
        preserveDrawingBuffer: true,
      });

      if (cancelled) {
        app.destroy(true, { children: true });
        return;
      }

      app.canvas.style.width = '100%';
      app.canvas.style.height = '100%';
      app.canvas.style.display = 'block';
      host.innerHTML = '';
      host.appendChild(app.canvas);
      stageCanvasRef.current = app.canvas;
      appRef.current = app;

      app.stage.sortableChildren = true;

      const ghost = new Container();
      ghost.zIndex = 999990;
      ghost.visible = false;
      ghost.alpha = 0.45;
      app.stage.addChild(ghost);
      ghostContainerRef.current = ghost;

      const overlay = new Graphics();
      overlay.zIndex = 999999;
      app.stage.addChild(overlay);
      overlayGraphicsRef.current = overlay;

      setAppReady(true);
    })();

    return () => {
      cancelled = true;
      setAppReady(false);
      layerObjectsRef.current.forEach((entry) => {
        if (entry.videoEl) {
          entry.videoEl.pause();
          entry.videoEl.src = '';
        }
      });
      layerObjectsRef.current.clear();
      if (appRef.current) {
        appRef.current.destroy(true, { children: true });
        appRef.current = null;
      }
      stageCanvasRef.current = null;
    };
  }, []);

  // Sync scene layers once Pixi app is ready
  useEffect(() => {
    const app = appRef.current;
    if (!app || !appReady) return;

    const currentIds = new Set(layers.map((l) => l.id));
    for (const [id, entry] of layerObjectsRef.current.entries()) {
      if (!currentIds.has(id)) {
        app.stage.removeChild(entry.container);
        entry.container.destroy({ children: true });
        if (entry.videoEl) {
          entry.videoEl.pause();
          entry.videoEl.src = '';
        }
        layerObjectsRef.current.delete(id);
      }
    }

    layers.forEach((layer, idx) => {
      if (layer.type === 'AUDIO') return;
      const existing = layerObjectsRef.current.get(layer.id);
      const assetKey =
        layer.type === 'SPINE'
          ? `${layer.jsonUrl}|${layer.atlasUrl}|${layer.pngUrl}`
          : layer.type === 'TEXT'
          ? `TEXT`
          : layer.url || '';

      if (existing && existing.assetKey === assetKey) {
        existing.container.zIndex = idx + 1;
        existing.layer = layer;
        return;
      }

      if (existing) {
        app.stage.removeChild(existing.container);
        existing.container.destroy({ children: true });
        layerObjectsRef.current.delete(layer.id);
      }

      const container = new Container();
      container.zIndex = idx + 1;
      app.stage.addChild(container);
      const record = {
        container,
        assetKey,
        layer,
        spine: null,
        skeletonJson: null,
        sprite: null,
        textNode: null,
        videoEl: null,
        loading: true,
        loadingAnims: new Set(),
      };
      layerObjectsRef.current.set(layer.id, record);

      (async () => {
        try {
          if (layer.type === 'SPINE') {
            const pose = {
              structure_id: layer.structureId || layer.pose?.structure_id,
              atlas_file: layer.atlasUrl || layer.pose?.atlas_file || layer.pose?.atlas_url,
              json_file: layer.jsonUrl || layer.pose?.json_file || layer.pose?.json_url,
              atlas_png: layer.pngUrl || layer.pose?.atlas_png || layer.pose?.png_url,
              ik_url: layer.ikUrl || layer.pose?.ik_url,
            };
            const { spine, skeletonJson } = await loadCharacterRig(null, pose);
            if (!layerObjectsRef.current.has(layer.id)) return;
            container.addChild(spine);
            record.spine = spine;
            record.skeletonJson = skeletonJson;
            record.loading = false;
            // Apply initial pose immediately
            applyTimelineAtTime(spine, [], 0, {});
            setRenderTick((t) => t + 1);
          } else if (layer.type === 'TEXT') {
            const txt = new Text({
              text: layer.text || '',
              style: {
                fontFamily: layer.fontFamily || 'Inter, sans-serif',
                fontSize: layer.fontSize || 24,
                fill: layer.color || '#fde047',
                fontWeight: layer.bold ? 'bold' : 'normal',
                fontStyle: layer.italic ? 'italic' : 'normal',
                align: layer.align || 'center',
                wordWrap: true,
                wordWrapWidth: STAGE_WIDTH - 90,
                stroke: { color: '#000000', width: 4 },
              },
            });
            txt.anchor.set(0.5);
            container.addChild(txt);
            record.textNode = txt;
            record.loading = false;
            setRenderTick((t) => t + 1);
          } else if (layer.url) {
            const proxied = toProxy(layer.url);
            if (/\.(webm|mp4)(\?|$)/i.test(proxied)) {
              const video = document.createElement('video');
              video.src = proxied;
              video.crossOrigin = 'anonymous';
              video.loop = true;
              video.muted = true;
              video.playsInline = true;
              await video.play().catch(() => {});
              if (!layerObjectsRef.current.has(layer.id)) return;
              const tex = Texture.from(video);
              const sp = new Sprite(tex);
              sp.anchor.set(layer.anchor ?? 0.5);
              container.addChild(sp);
              record.sprite = sp;
              record.videoEl = video;
            } else {
              const tex = await Assets.load(proxied);
              if (!layerObjectsRef.current.has(layer.id)) return;
              const sp = new Sprite(tex);
              sp.anchor.set(layer.anchor ?? 0.5);
              container.addChild(sp);
              record.sprite = sp;
            }
            record.loading = false;
            setRenderTick((t) => t + 1);
          }
        } catch (err) {
          console.warn(`Studio stage failed to load layer ${layer.name}:`, err);
          record.loading = false;
        }
      })();
    });
  }, [appReady, layers]);

  // Render Path End (B) ghost when Path mode is active
  const selectedLayer = layers.find((l) => l.id === selectedLayerId) || null;
  useEffect(() => {
    const ghost = ghostContainerRef.current;
    if (!appReady || !ghost) return;

    if (!selectedLayer || !selectedLayer.pathEnabled || selectedLayer.type !== 'SPINE' || isPlaying) {
      ghost.visible = false;
      return;
    }

    const key = `${selectedLayer.jsonUrl}|${selectedLayer.atlasUrl}|${selectedLayer.pngUrl}`;
    if (ghostKeyRef.current !== key) {
      ghostKeyRef.current = key;
      ghost.removeChildren().forEach((c) => c.destroy({ children: true }));
      const pose = {
        structure_id: selectedLayer.structureId || selectedLayer.pose?.structure_id,
        atlas_file: selectedLayer.atlasUrl || selectedLayer.pose?.atlas_file || selectedLayer.pose?.atlas_url,
        json_file: selectedLayer.jsonUrl || selectedLayer.pose?.json_file || selectedLayer.pose?.json_url,
        atlas_png: selectedLayer.pngUrl || selectedLayer.pose?.atlas_png || selectedLayer.pose?.png_url,
        ik_url: selectedLayer.ikUrl || selectedLayer.pose?.ik_url,
      };
      loadCharacterRig(null, pose)
        .then(({ spine }) => {
          if (ghostKeyRef.current !== key) return;
          applyTimelineAtTime(spine, [], 0, {});
          ghost.addChild(spine);
        })
        .catch(() => {});
    }

    const ep = selectedLayer.endPose || {
      x: (selectedLayer.x ?? STAGE_WIDTH / 2) + 140,
      y: selectedLayer.y ?? STAGE_HEIGHT * 0.85,
      scale: selectedLayer.scale ?? 0.48,
      rotation: selectedLayer.rotation ?? 0,
    };
    ghost.visible = true;
    ghost.x = ep.x;
    ghost.y = ep.y;
    const sc = ep.scale ?? selectedLayer.scale ?? 0.48;
    ghost.scale.set(selectedLayer.flipX ? -sc : sc, sc);
    ghost.rotation = ((ep.rotation ?? 0) * Math.PI) / 180;
  }, [appReady, isPlaying, selectedLayer]);

  // Apply transforms, animations, filters, and selection handles
  useEffect(() => {
    if (!appReady || !appRef.current) return;

    layers.forEach((layer) => {
      if (layer.type === 'AUDIO') return;
      const rec = layerObjectsRef.current.get(layer.id);
      if (!rec) return;

      const start = layer.startTime ?? 0;
      const dur = layer.duration ?? 10;
      const inRange = time >= start && time <= start + dur;
      rec.container.visible = layer.visible !== false && inRange;

      const adj = layer.adjust || {};
      const opacityVal = (adj.opacity ?? (layer.opacity ?? 1) * 100) / 100;
      rec.container.alpha = Math.min(1, Math.max(0, opacityVal));

      // Apply Adjust filters when modified from defaults
      const hasAdj =
        (adj.hue ?? 0) !== 0 ||
        (adj.saturation ?? 100) !== 100 ||
        (adj.brightness ?? 100) !== 100 ||
        (adj.contrast ?? 100) !== 100;
      if (hasAdj) {
        const cm = new ColorMatrixFilter();
        if (adj.hue) cm.hue(adj.hue, false);
        if ((adj.saturation ?? 100) !== 100) cm.saturate((adj.saturation - 100) / 100, true);
        if ((adj.brightness ?? 100) !== 100) cm.brightness(adj.brightness / 100, true);
        if ((adj.contrast ?? 100) !== 100) cm.contrast((adj.contrast - 100) / 100, true);
        rec.container.filters = [cm];
      } else {
        rec.container.filters = null;
      }

      // Use Start pose when paused in Path mode, interpolated pose when playing
      const poseTransform =
        layer.pathEnabled && isPlaying
          ? getInterpolatedPose(layer, time)
          : {
              x: layer.x ?? STAGE_WIDTH / 2,
              y: layer.y ?? STAGE_HEIGHT / 2,
              scale: layer.scale ?? layer.scaleX ?? 1,
              rotation: layer.rotation ?? 0,
            };

      rec.container.x = poseTransform.x;
      rec.container.y = poseTransform.y;
      rec.container.rotation = ((poseTransform.rotation ?? 0) * Math.PI) / 180;

      if (layer.type === 'SPINE') {
        const s = poseTransform.scale ?? 0.48;
        rec.container.scale.set(layer.flipX ? -s : s, s);
        if (rec.spine) {
          const clip = layer.timeline?.animations?.[0];
          const spd = clip?.speed ?? 1;
          const localT = Math.max(0, (time - (clip?.delay ?? start)) * spd);
          if (clip?.customFkData) {
            const animName = `__custom_${clip.id}`;
            if (!rec.spine.skeleton.data.findAnimation(animName) && rec.skeletonJson) {
              const normalized = normalizeAnimationForSpine42(clip.customFkData);
              const parsed = rec.skeletonJson.readAnimation(
                normalized,
                animName,
                rec.spine.skeleton.data
              );
              if (parsed) rec.spine.skeleton.data.animations.push(parsed);
            }
            const track = rec.spine.state.setAnimation(0, animName, true);
            if (track) track.trackTime = localT;
            rec.spine.skeleton.setToSetupPose();
            rec.spine.state.apply(rec.spine.skeleton);
            refreshSpineMesh(rec.spine);
          } else {
            const clips = [];
            const structAnims = layer.structureId
              ? structures[String(layer.structureId)]?.animations
              : null;
            const ensureLoaded = (kindKey, structKey, animName) => {
              if (!animName) return;
              if (!rec.spine.skeleton.data.findAnimation(animName) && rec.skeletonJson) {
                const list = structAnims?.[structKey] || [];
                const found = list.find((x) => (typeof x === 'string' ? x : x.title) === animName);
                const url = typeof found === 'object' ? found?.animation_url : null;
                if (url && !rec.loadingAnims.has(animName)) {
                  rec.loadingAnims.add(animName);
                  loadPresetAnimation(rec.spine, rec.skeletonJson, animName, url)
                    .then(() => {
                      if (rec.spine) applyTimelineAtTime(rec.spine, clips, localT, {});
                    })
                    .catch(() => {});
                  return;
                }
              }
              clips.push({
                kind: kindKey,
                animationName: animName,
                startTime: 0,
                duration: clip?.duration || 10,
              });
            };
            ensureLoaded('primary', 'PRIMARY', clip?.primary);
            ensureLoaded('expression', 'EXPRESSION', clip?.expression);
            ensureLoaded('hands', 'HAND', clip?.hands);
            ensureLoaded('legs', 'LEGS', clip?.legs);
            applyTimelineAtTime(rec.spine, clips, localT, {});
          }
        }
      } else if (layer.type === 'TEXT') {
        rec.container.scale.set(layer.flipX ? -1 : 1, 1);
        if (rec.textNode) {
          rec.textNode.text = layer.text || '';
          rec.textNode.style.fontSize = layer.fontSize || 34;
          rec.textNode.style.fill = layer.color || '#111827';
        }
      } else {
        const sx = layer.scaleX ?? 1;
        const sy = layer.scaleY ?? 1;
        rec.container.scale.set(layer.flipX ? -sx : sx, sy);
      }
    });

    // Draw selection box + 8 handles + rotation handle + Path dashed line
    const overlay = overlayGraphicsRef.current;
    if (overlay) {
      overlay.clear();
      handleBoundsRef.current = null;
      const selRec = selectedLayerId ? layerObjectsRef.current.get(selectedLayerId) : null;
      // Hide selection box during movie export (`window.__isRenderingMovie`)
      const hideOverlay = Boolean(window.__isRenderingMovie);
      if (!hideOverlay && selRec && selRec.container.visible && selectedLayer) {
        if (selectedLayer.pathEnabled && selectedLayer.endPose && !isPlaying) {
          const sx = selectedLayer.x ?? STAGE_WIDTH / 2;
          const sy = selectedLayer.y ?? STAGE_HEIGHT / 2;
          const ex = selectedLayer.endPose.x ?? sx;
          const ey = selectedLayer.endPose.y ?? sy;
          const dist = Math.hypot(ex - sx, ey - sy);
          const steps = Math.max(1, Math.floor(dist / 10));
          for (let i = 0; i < steps; i += 2) {
            const t0 = i / steps;
            const t1 = Math.min(1, (i + 1) / steps);
            overlay
              .moveTo(sx + (ex - sx) * t0, sy + (ey - sy) * t0)
              .lineTo(sx + (ex - sx) * t1, sy + (ey - sy) * t1);
          }
          overlay.stroke({ color: 0x6366f1, width: 2, alpha: 0.9 });
          overlay.circle(sx, sy, 5).fill({ color: 0x3b82f6 });
          overlay.circle(ex, ey, 5).fill({ color: 0x8b5cf6 });
        }

        const b = selRec.container.getBounds();
        const pad = 4;
        const bx = b.x - pad;
        const by = b.y - pad;
        const bw = b.width + pad * 2;
        const bh = b.height + pad * 2;
        const cx = bx + bw / 2;
        const cy = by + bh / 2;

        overlay.rect(bx, by, bw, bh).stroke({ color: 0x93c5fd, width: 1.5, alpha: 0.95 });

        const corners = [
          { x: bx, y: by },
          { x: bx + bw / 2, y: by },
          { x: bx + bw, y: by },
          { x: bx + bw, y: by + bh / 2 },
          { x: bx + bw, y: by + bh },
          { x: bx + bw / 2, y: by + bh },
          { x: bx, y: by + bh },
          { x: bx, y: by + bh / 2 },
        ];
        corners.forEach((pt) => {
          overlay
            .circle(pt.x, pt.y, 4)
            .fill({ color: 0xffffff })
            .stroke({ color: 0x60a5fa, width: 1.5 });
        });

        // Top rotation stem + handle
        const rotPt = { x: cx, y: by - 22 };
        overlay.moveTo(cx, by).lineTo(rotPt.x, rotPt.y).stroke({ color: 0x93c5fd, width: 1.5 });
        overlay
          .circle(rotPt.x, rotPt.y, 4.5)
          .fill({ color: 0xffffff })
          .stroke({ color: 0x60a5fa, width: 1.5 });

        handleBoundsRef.current = { x: bx, y: by, width: bw, height: bh, cx, cy, rotPt, corners };
      }
    }
  }, [appReady, isPlaying, layers, renderTick, selectedLayer, selectedLayerId, structures, time]);

  const toStageCoords = (clientX, clientY) => {
    const canvas = stageCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * STAGE_WIDTH,
      y: ((clientY - rect.top) / rect.height) * STAGE_HEIGHT,
    };
  };

  const handlePointerDown = (e) => {
    const pt = toStageCoords(e.clientX, e.clientY);

    // 1. Check rotation or resize handles of currently selected layer
    const hb = handleBoundsRef.current;
    if (hb && selectedLayer && !selectedLayer.locked) {
      if (Math.hypot(pt.x - hb.rotPt.x, pt.y - hb.rotPt.y) <= 10) {
        dragRef.current = {
          mode: 'rotate',
          layerId: selectedLayer.id,
          cx: hb.cx,
          cy: hb.cy,
        };
        return;
      }
      const hitCorner = hb.corners.some((c) => Math.hypot(pt.x - c.x, pt.y - c.y) <= 9);
      if (hitCorner) {
        const startDist = Math.max(10, Math.hypot(pt.x - hb.cx, pt.y - hb.cy));
        dragRef.current = {
          mode: 'scale',
          layerId: selectedLayer.id,
          cx: hb.cx,
          cy: hb.cy,
          startDist,
          origScale: selectedLayer.scale ?? selectedLayer.scaleX ?? 1,
          isSpine: selectedLayer.type === 'SPINE',
        };
        return;
      }
    }

    // 2. Check Path End (B) ghost drag
    if (
      selectedLayer?.pathEnabled &&
      selectedLayer.endPose &&
      !selectedLayer.locked &&
      ghostContainerRef.current?.visible
    ) {
      const gb = ghostContainerRef.current.getBounds();
      if (pt.x >= gb.x && pt.x <= gb.x + gb.width && pt.y >= gb.y && pt.y <= gb.y + gb.height) {
        dragRef.current = {
          mode: 'moveEnd',
          layerId: selectedLayer.id,
          startX: pt.x,
          startY: pt.y,
          origX: selectedLayer.endPose.x,
          origY: selectedLayer.endPose.y,
        };
        return;
      }
    }

    // 3. Hit test layers top-to-bottom
    let hitLayer = null;
    for (let i = layers.length - 1; i >= 0; i--) {
      const l = layers[i];
      if (l.type === 'AUDIO' || l.visible === false) continue;
      const rec = layerObjectsRef.current.get(l.id);
      if (!rec || !rec.container.visible) continue;
      const b = rec.container.getBounds();
      if (pt.x >= b.x && pt.x <= b.x + b.width && pt.y >= b.y && pt.y <= b.y + b.height) {
        hitLayer = l;
        break;
      }
    }

    if (hitLayer) {
      setSelectedLayerId(hitLayer.id);
      if (!hitLayer.locked) {
        dragRef.current = {
          mode: 'move',
          layerId: hitLayer.id,
          startX: pt.x,
          startY: pt.y,
          origX: hitLayer.x ?? STAGE_WIDTH / 2,
          origY: hitLayer.y ?? STAGE_HEIGHT / 2,
        };
      }
    } else {
      setSelectedLayerId(null);
    }
  };

  const handlePointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const pt = toStageCoords(e.clientX, e.clientY);

    if (d.mode === 'move') {
      updateLayer(d.layerId, {
        x: d.origX + (pt.x - d.startX),
        y: d.origY + (pt.y - d.startY),
      });
    } else if (d.mode === 'moveEnd') {
      updateLayer(d.layerId, (layer) => ({
        ...layer,
        endPose: {
          ...layer.endPose,
          x: d.origX + (pt.x - d.startX),
          y: d.origY + (pt.y - d.startY),
        },
      }));
    } else if (d.mode === 'scale') {
      const dist = Math.max(10, Math.hypot(pt.x - d.cx, pt.y - d.cy));
      const nextScale = Math.min(4, Math.max(0.08, d.origScale * (dist / d.startDist)));
      if (d.isSpine) {
        updateLayer(d.layerId, { scale: Number(nextScale.toFixed(3)) });
      } else {
        updateLayer(d.layerId, {
          scaleX: Number(nextScale.toFixed(3)),
          scaleY: Number(nextScale.toFixed(3)),
        });
      }
    } else if (d.mode === 'rotate') {
      const deg = (Math.atan2(pt.y - d.cy, pt.x - d.cx) * 180) / Math.PI + 90;
      updateLayer(d.layerId, { rotation: Math.round(deg) });
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleDoubleClick = () => {
    const sel = layers.find((l) => l.id === selectedLayerId);
    if (sel?.type === 'SPINE') {
      openIkEditorForLayer(sel);
    }
  };

  return (
    <div className="studio-stage-wrapper">
      <div
        ref={hostRef}
        className="studio-stage-frame"
        style={{
          width: STAGE_WIDTH * stageZoom,
          height: STAGE_HEIGHT * stageZoom,
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onDoubleClick={handleDoubleClick}
      />
    </div>
  );
};
