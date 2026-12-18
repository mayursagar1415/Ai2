import React, { useEffect, useRef, useState } from 'react';
import { Application, Container, Graphics, Point } from 'pixi.js';
import { Physics } from '@esotericsoftware/spine-pixi-v8';
import { TransformComponent, TransformWrapper, useControls } from 'react-zoom-pan-pinch';
import { Hand, Minus, Plus, RotateCcw } from 'lucide-react';
import { useIkEditor } from '../context/IkEditorContext';
import {
  captureIkPose,
  findIkConstraint,
  getEyeBones,
  getHandIkConstraints,
  getIgnoredIkSet,
  getIkConstraints,
  getNeckBone,
  loadCharacterRig,
  loadPresetAnimation,
  refreshSpineMesh,
  setHandIkMix,
} from '../utils/spineIkHelpers';

const ROTATE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 640 640"><path fill="#202327" d="M544.1 256h7.9c13.3 0 24-10.7 24-24V88c0-9.7-5.8-18.5-14.8-22.2S541.9 64.2 535 71l-51.7 51.8C439 86.1 382 64 320 64C191 64 84.3 159.4 66.6 283.5c-2.5 17.5 9.6 33.7 27.1 36.2s33.7-9.7 36.2-27.1C143.2 199.5 223.3 128 320 128c44.4 0 85.2 15 117.7 40.3L391 215c-6.9 6.9-8.9 17.2-5.2 26.2S398.3 256 408 256zm29.4 100.5c2.5-17.5-9.7-33.7-27.1-36.2s-33.7 9.7-36.2 27.1c-13.3 93-93.4 164.5-190.1 164.5c-44.4 0-85.2-15-117.7-40.3L249 425c6.9-6.9 8.9-17.2 5.2-26.2S241.7 384 232 384H88c-13.3 0-24 10.7-24 24v144c0 9.7 5.8 18.5 14.8 22.2s19.3 1.6 26.2-5.2l51.8-51.8C201 553.9 258 576 320 576c129 0 235.7-95.4 253.4-219.5z"/></svg>';

const CanvasViewControls = ({ isPanning, onPanToggle, onResetCanvas, resetDisabled }) => {
  const { zoomIn, zoomOut } = useControls();
  return (
    <div className="ik-animation-canvas-view-controls" data-timeline-interactive="true">
      <button
        type="button"
        className={`ik-animation-canvas-view-button${isPanning ? ' is-active' : ''}`}
        aria-label="Pan canvas"
        aria-pressed={isPanning}
        title="Pan canvas · Space-drag also works"
        onClick={onPanToggle}
      >
        <Hand size={18} />
      </button>
      <button
        type="button"
        className="ik-animation-canvas-view-button"
        aria-label="Reset canvas"
        title="Reset canvas"
        disabled={resetDisabled}
        onClick={resetDisabled ? undefined : onResetCanvas}
      >
        <RotateCcw size={17} />
      </button>
      <button
        type="button"
        className="ik-animation-canvas-view-button"
        aria-label="Zoom canvas in"
        title="Zoom canvas in"
        onClick={() => zoomIn()}
      >
        <Plus size={15} />
      </button>
      <button
        type="button"
        className="ik-animation-canvas-view-button"
        aria-label="Zoom canvas out"
        title="Zoom canvas out"
        onClick={() => zoomOut()}
      >
        <Minus size={15} />
      </button>
    </div>
  );
};

const ViewportBridge = ({ containerRef, isPanning, isSpacePressed }) => {
  const { resetTransform } = useControls();
  const {
    editorRef,
    selectorRef,
    animationsStackRef,
    keyFrames,
    setKeyFrames,
    pointerPosition,
    isPlaying,
    loadState,
    setLoadState,
    setInitialValues,
    presets,
    selectedCharacter,
    selectedPose,
  } = useIkEditor();

  const presetsRef = useRef(presets);
  presetsRef.current = presets;

  useEffect(() => {
    const onZoomChange = (e) => {
      const app = editorRef.current?.app;
      const host = containerRef.current;
      if (!app || !host) return;
      const zoomScale = Math.max(1, e.detail?.scale ?? 1);
      const targetRes = Math.min(6, (window.devicePixelRatio || 1) * zoomScale);
      if (Math.abs(app.renderer.resolution - targetRes) > 0.15) {
        app.renderer.resolution = targetRes;
        app.renderer.resize(
          Math.max(1, host.clientWidth),
          Math.max(1, host.clientHeight)
        );
      }
    };
    window.addEventListener('ik-zoom-resolution-update', onZoomChange);
    return () =>
      window.removeEventListener('ik-zoom-resolution-update', onZoomChange);
  }, [containerRef, editorRef]);

  useEffect(() => {
    const onReset = () => {
      selectorRef.current?.unselect?.();
      resetTransform();
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          selectorRef.current?.fitCharacterToViewport?.(56);
        });
      });
    };
    window.addEventListener('ik-animation-mobile-reset-canvas', onReset);
    return () => window.removeEventListener('ik-animation-mobile-reset-canvas', onReset);
  }, [resetTransform, selectorRef]);

  useEffect(() => {
    const host = containerRef.current;
    if (!host) return;

    let destroyed = false;
    let initialized = false;
    let app = null;
    const cleanupCallbacks = [];

    (async () => {
      try {
        setLoadState('LOADING');
        app = new Application();
        await app.init({
          background: '#141517',
          backgroundAlpha: 1,
          antialias: true,
          resolution: window.devicePixelRatio || 1,
          autoDensity: true,
          resizeTo: host,
        });
        initialized = true;
        if (destroyed) {
          app.destroy(true);
          return;
        }

        host.innerHTML = '';
        app.canvas.style.width = '100%';
        app.canvas.style.height = '100%';
        app.canvas.style.display = 'block';
        host.appendChild(app.canvas);

        const { spine, skeletonJson, initialValues } = await loadCharacterRig(
          selectedCharacter,
          selectedPose
        );
        if (destroyed) return;

        setInitialValues(initialValues);
        app.stage.sortableChildren = true;
        app.stage.eventMode = 'static';
        app.stage.addChild(spine);

        const fitCharacterToViewport = (padding = 56) => {
          if (!app || !spine) return;
          const w = Math.max(1, app.renderer.screen.width);
          const h = Math.max(1, app.renderer.screen.height);
          spine.scale.set(1);
          spine.position.set(0, 0);
          const bounds = spine.getLocalBounds();
          if (!bounds || bounds.width <= 0 || bounds.height <= 0) return;

          const availW = Math.max(1, w - padding * 2);
          const availH = Math.max(1, h - padding * 2);
          const scale = Math.min(availW / bounds.width, availH / bounds.height, 1.5);
          if (!Number.isFinite(scale) || scale <= 0) return;

          spine.scale.set(scale);
          const cx = bounds.x + bounds.width / 2;
          const cy = bounds.y + bounds.height / 2;
          spine.position.set(w / 2 - cx * scale, h / 2 - cy * scale);
        };

        fitCharacterToViewport(56);

        // Overlay container for IK handles, neck rotation, and eye joystick
        const overLayContainer = new Container();
        overLayContainer.zIndex = 9999;
        overLayContainer.sortableChildren = true;
        app.stage.addChild(overLayContainer);

        const ikGraphicsMap = new Map();
        const handConstraints = new Set(
          getHandIkConstraints(spine.skeleton).map((c) => c.data?.name)
        );
        let lockHands = false;
        let lockEyes = false;
        let lockBody = false;

        const selector = {
          app,
          spine,
          overLayContainer,
          selectedIkConstraintName: null,
          fitCharacterToViewport,
          unselect: () => {
            selector.selectedIkConstraintName = null;
            redrawAllIkHandles();
          },
          setCustomAnimationControlLocks: () => {},
          resetCustomAnimationControls: () => {},
        };

        const getCanvasScaleFactor = () => {
          const rect = app.canvas.getBoundingClientRect();
          const offsetW = app.canvas.offsetWidth || 0;
          if (!rect || offsetW <= 0) return 1;
          return Math.max(1, rect.width / offsetW);
        };
        const invScale = () => 1 / getCanvasScaleFactor();

        const setPointerClass = (active, kind) => {
          app.canvas.classList.toggle('ik-animation-ik-pointer', active);
          if (active && kind) {
            app.canvas.dataset.ikRecordingKind = kind;
          } else {
            delete app.canvas.dataset.ikRecordingKind;
          }
        };

        const drawIkHandle = (g, isSelected) => {
          g.clear()
            .circle(0, 0, isSelected ? 16 : 14)
            .fill({
              color: isSelected ? 4359668 : 1777187,
              alpha: isSelected ? 0.32 : 0.88,
            })
            .stroke({
              width: isSelected ? 3 : 2,
              color: isSelected ? 4359668 : 6844540,
              alpha: isSelected ? 1 : 0.8,
            })
            .circle(0, 0, isSelected ? 7 : 6)
            .fill({
              color: isSelected ? 16777215 : 10133932,
              alpha: isSelected ? 1 : 0.88,
            });
        };

        const redrawAllIkHandles = () => {
          ikGraphicsMap.forEach((g, name) => {
            drawIkHandle(g, name === selector.selectedIkConstraintName);
          });
        };

        const toPixiGlobal = (skelX, skelY) =>
          spine.toGlobal(new Point(skelX, skelY));

        const toSkeletonCoords = (pixiX, pixiY) =>
          spine.toLocal(new Point(pixiX, pixiY));

        const ignoredIkSet = getIgnoredIkSet(
          selectedPose?.enableIKBones || selectedCharacter?.enableIKBones
        );

        getIkConstraints(spine.skeleton).forEach((constraint) => {
          if (!constraint.target || ignoredIkSet.has(constraint.target.data.name)) {
            return;
          }
          const g = new Graphics();
          g.label = `${constraint.data.name}-ik-handler`;
          g.zIndex = 2;
          drawIkHandle(g, false);
          g.eventMode = 'static';
          g.cursor = 'move';

          g.on('pointerover', () => {
            if (!lockHands || !handConstraints.has(constraint.data.name)) {
              setPointerClass(true, 'ik');
            }
          });
          g.on('pointerout', () => setPointerClass(false));
          g.on('pointerdown', (e) => {
            if (lockHands && handConstraints.has(constraint.data.name)) return;
            e.stopPropagation();
            selector.selectedIkConstraintName = constraint.data.name;
            setPointerClass(true, 'ik');
            redrawAllIkHandles();
          });

          ikGraphicsMap.set(constraint.data.name, g);
          overLayContainer.addChild(g);

          const updateHandlePos = () => {
            if (g.destroyed) return;
            g.scale.set(invScale());
            const lastBone = constraint.bones[constraint.bones.length - 1];
            if (!lastBone) return;
            const len = lastBone.data.length ?? 0;
            const wx = lastBone.worldX + len * lastBone.a;
            const wy = lastBone.worldY + len * lastBone.c;
            const pt = toPixiGlobal(wx, wy);
            g.position.set(pt.x, pt.y);
          };
          app.ticker.add(updateHandlePos);
          cleanupCallbacks.push(() => app.ticker.remove(updateHandlePos));
        });

        // Neck rotation handle
        const neckBone = getNeckBone(spine.skeleton);
        const neckTether = new Graphics();
        const neckHandle = new Container();
        const neckCircle = new Graphics();
        const neckIcon = new Graphics();
        neckIcon.svg(ROTATE_SVG);
        neckIcon.scale.set(15 / 640);
        neckIcon.position.set(-7.5, -7.5);
        neckIcon.eventMode = 'none';
        neckHandle.addChild(neckCircle, neckIcon);

        let neckActive = false;
        let neckDragging = false;
        let neckAngle = -Math.PI / 2;
        let neckStartAngle = neckAngle;
        let neckPointerStartAngle = 0;
        let neckStartX = 0;
        let neckStartY = 0;
        let neckInitialRot = 0;

        const drawNeckHandle = () => {
          neckCircle
            .clear()
            .circle(0, 0, 18)
            .fill({ color: 0xffffff, alpha: 0.001 })
            .circle(0, 0, 10)
            .fill({ color: 0xffffff, alpha: 1 })
            .stroke({
              width: neckActive ? 2 : 1,
              color: neckActive ? 4359668 : 14278114,
              alpha: 1,
            });
        };

        const drawNeckTether = (from, to) => {
          neckTether.clear();
          const dx = to.x - from.x;
          const dy = to.y - from.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= 0) return;
          const sc = invScale();
          const dash = 5 * sc;
          const gap = 4 * sc;
          for (let d = 8 * sc; d < dist - 12 * sc; d += dash + gap) {
            const t0 = d / dist;
            const t1 = Math.min(d + dash, dist - 12 * sc) / dist;
            neckTether
              .moveTo(from.x + dx * t0, from.y + dy * t0)
              .lineTo(from.x + dx * t1, from.y + dy * t1);
          }
          neckTether.stroke({
            width: sc,
            color: neckActive ? 0xffffff : 8226191,
            alpha: neckActive ? 0.9 : 0.62,
          });
        };

        const getNeckHandlePos = (origin) => {
          const sc = invScale();
          const dist = 105 * sc;
          return new Point(
            origin.x + Math.cos(neckAngle) * dist,
            origin.y + Math.sin(neckAngle) * dist
          );
        };

        let endNeckDrag = () => {};
        if (neckBone) {
          neckTether.zIndex = 1;
          neckHandle.zIndex = 3;
          neckHandle.label = 'NECK_ROTATION_HANDLE';
          neckHandle.eventMode = 'static';
          neckHandle.cursor = 'grab';
          drawNeckHandle();
          overLayContainer.addChild(neckTether, neckHandle);

          const updateNeckPos = () => {
            if (neckHandle.destroyed || neckTether.destroyed) return;
            neckHandle.scale.set(invScale());
            const origin = toPixiGlobal(neckBone.worldX, neckBone.worldY);
            neckHandle.position.copyFrom(getNeckHandlePos(origin));
            drawNeckTether(origin, neckHandle.position);
          };

          const onNeckMove = (e) => {
            if (!neckDragging || lockBody) return;
            if (Math.hypot(e.global.x - neckStartX, e.global.y - neckStartY) < 3) return;
            const origin = toPixiGlobal(neckBone.worldX, neckBone.worldY);
            let delta =
              Math.atan2(e.global.y - origin.y, e.global.x - origin.x) -
              neckPointerStartAngle;
            if (delta > Math.PI) delta -= Math.PI * 2;
            if (delta < -Math.PI) delta += Math.PI * 2;
            neckBone.rotation = neckInitialRot - (delta * 180) / Math.PI;
            neckAngle = neckStartAngle + delta;
            neckHandle.position.copyFrom(getNeckHandlePos(origin));
            refreshSpineMesh(spine);
            drawNeckTether(origin, neckHandle.position);
          };

          endNeckDrag = () => {
            if (!neckDragging) return;
            neckDragging = false;
            neckActive = false;
            neckHandle.cursor = 'grab';
            drawNeckHandle();
            setPointerClass(false);
            app.stage.off('globalpointermove', onNeckMove);
          };

          selector.resetCustomAnimationControls = () => {
            endNeckDrag();
            neckAngle = -Math.PI / 2;
            neckStartAngle = neckAngle;
            neckActive = false;
            drawNeckHandle();
            updateNeckPos();
          };

          neckHandle.on('pointerover', () => {
            if (!lockBody) setPointerClass(true, 'body');
          });
          neckHandle.on('pointerout', () => {
            if (!neckDragging) setPointerClass(false);
          });
          neckHandle.on('pointerdown', (e) => {
            if (lockBody) return;
            e.stopPropagation();
            selector.unselect();
            neckActive = true;
            neckDragging = true;
            neckHandle.cursor = 'grabbing';
            setPointerClass(true, 'body');
            drawNeckHandle();
            const origin = toPixiGlobal(neckBone.worldX, neckBone.worldY);
            neckPointerStartAngle = Math.atan2(
              e.global.y - origin.y,
              e.global.x - origin.x
            );
            neckStartAngle = neckAngle;
            neckStartX = e.global.x;
            neckStartY = e.global.y;
            neckInitialRot = neckBone.rotation;
            app.stage.on('globalpointermove', onNeckMove);
            app.stage.once('pointerup', endNeckDrag);
            app.stage.once('pointerupoutside', endNeckDrag);
          });
          neckHandle.on('pointerup', endNeckDrag);
          neckHandle.on('pointerupoutside', endNeckDrag);
          app.ticker.add(updateNeckPos);
          cleanupCallbacks.push(() => {
            app.ticker.remove(updateNeckPos);
            app.stage.off('globalpointermove', onNeckMove);
          });
        }

        // Eye joystick handle
        const eyeBones = getEyeBones(spine.skeleton);
        const eyeTether = new Graphics();
        const eyeRing = new Graphics();
        const eyeKnob = new Graphics();
        const eyeInitX = new Map(eyeBones.map((b) => [b.data.name, b.x]));
        const eyeInitY = new Map(eyeBones.map((b) => [b.data.name, b.y]));
        const eyeMaxRange = 3.5;
        const eyeRingRadius = 27;
        const eyeOffsetX = 76;
        const eyeOffsetY = 8;
        let eyeActive = false;
        let eyeDragging = false;

        const getEyeRestLocal = (bone) => {
          const lx = eyeInitX.get(bone.data.name) ?? bone.x;
          const ly = eyeInitY.get(bone.data.name) ?? bone.y;
          const p = bone.parent;
          if (!p) return new Point(lx, ly);
          return new Point(
            lx * p.a + ly * p.b + p.worldX,
            lx * p.c + ly * p.d + p.worldY
          );
        };

        const getEyeCenterLocal = () => {
          if (!eyeBones.length) return null;
          const pts = eyeBones.map(getEyeRestLocal);
          return new Point(
            pts.reduce((s, p) => s + p.x, 0) / pts.length,
            pts.reduce((s, p) => s + p.y, 0) / pts.length
          );
        };

        const getEyeRingPos = (eyeGlobal) => {
          const sc = invScale();
          return new Point(
            eyeGlobal.x - eyeOffsetX * sc,
            eyeGlobal.y - eyeOffsetY * sc
          );
        };

        const drawEyeRing = () => {
          eyeRing
            .clear()
            .circle(0, 0, eyeRingRadius + 5)
            .fill({ color: 0xffffff, alpha: 0.001 })
            .circle(0, 0, eyeRingRadius)
            .fill({ color: 1514014, alpha: 0.92 })
            .stroke({
              width: eyeActive ? 2 : 1.25,
              color: eyeActive ? 0xffffff : 7634054,
              alpha: 1,
            })
            .moveTo(-eyeRingRadius + 6, 0)
            .lineTo(eyeRingRadius - 6, 0)
            .moveTo(0, -eyeRingRadius + 6)
            .lineTo(0, eyeRingRadius - 6)
            .stroke({ width: 1, color: 7634054, alpha: 0.34 });
        };

        const drawEyeKnob = () => {
          eyeKnob
            .clear()
            .circle(0, 0, 17)
            .fill({ color: 0xffffff, alpha: 0.001 })
            .circle(0, 0, 12)
            .fill({ color: 0xffffff, alpha: 1 })
            .stroke({
              width: eyeActive ? 2 : 1,
              color: eyeActive ? 4359668 : 14278114,
              alpha: 1,
            })
            .ellipse(0, 0, 6.5, 4.25)
            .stroke({ width: 1.4, color: 2106151, alpha: 1 })
            .circle(0, 0, 2.1)
            .fill({ color: 2106151, alpha: 1 });
        };

        const updateEyeOverlay = () => {
          if (!eyeBones.length || eyeKnob.destroyed || eyeRing.destroyed) return;
          const centerLocal = getEyeCenterLocal();
          if (!centerLocal) return;
          const sc = invScale();
          const eyeGlobal = toPixiGlobal(centerLocal.x, centerLocal.y);
          const ringPos = getEyeRingPos(eyeGlobal);
          eyeRing.scale.set(sc);
          eyeKnob.scale.set(sc);
          eyeRing.position.copyFrom(ringPos);

          eyeTether.clear();
          const dx = ringPos.x - eyeGlobal.x;
          const dy = ringPos.y - eyeGlobal.y;
          const dist = Math.max(Math.hypot(dx, dy), 1e-4);
          const endDist = Math.max(8 * sc, dist - eyeRingRadius * sc - 3 * sc);
          for (let d = 8 * sc; d < endDist; d += 7 * sc) {
            const d2 = Math.min(endDist, d + 3 * sc);
            eyeTether
              .moveTo(eyeGlobal.x + (dx * d) / dist, eyeGlobal.y + (dy * d) / dist)
              .lineTo(eyeGlobal.x + (dx * d2) / dist, eyeGlobal.y + (dy * d2) / dist);
          }
          eyeTether.stroke({
            width: sc,
            color: eyeActive ? 0xffffff : 8226191,
            alpha: eyeActive ? 0.82 : 0.5,
          });

          const avgDelta = eyeBones.reduce((acc, b) => {
            const rest = getEyeRestLocal(b);
            acc.x += b.worldX - rest.x;
            acc.y += b.worldY - rest.y;
            return acc;
          }, new Point(0, 0));
          avgDelta.x /= eyeBones.length;
          avgDelta.y /= eyeBones.length;
          const mag = Math.hypot(avgDelta.x, avgDelta.y);
          if (mag < 1e-4) {
            eyeKnob.position.copyFrom(ringPos);
            return;
          }
          const movedGlobal = toPixiGlobal(
            centerLocal.x + avgDelta.x,
            centerLocal.y + avgDelta.y
          );
          const gx = movedGlobal.x - eyeGlobal.x;
          const gy = movedGlobal.y - eyeGlobal.y;
          const gDist = Math.max(Math.hypot(gx, gy), 1e-4);
          const knobDist = Math.min(1, mag / eyeMaxRange) * (eyeRingRadius - 3) * sc;
          eyeKnob.position.set(
            ringPos.x + (gx / gDist) * knobDist,
            ringPos.y + (gy / gDist) * knobDist
          );
        };

        let endEyeDrag = () => {};
        if (eyeBones.length) {
          eyeTether.zIndex = 1;
          eyeRing.zIndex = 2;
          eyeKnob.zIndex = 3;
          eyeKnob.label = 'EYE_JOYSTICK_HANDLE';
          eyeKnob.eventMode = 'static';
          eyeKnob.cursor = 'grab';
          drawEyeRing();
          drawEyeKnob();
          overLayContainer.addChild(eyeTether, eyeRing, eyeKnob);

          const onEyeMove = (e) => {
            if (!eyeDragging || lockEyes) return;
            const centerLocal = getEyeCenterLocal();
            if (!centerLocal) return;
            const sc = invScale();
            const eyeGlobal = toPixiGlobal(centerLocal.x, centerLocal.y);
            const ringPos = getEyeRingPos(eyeGlobal);
            const vx = e.global.x - ringPos.x;
            const vy = e.global.y - ringPos.y;
            const vDist = Math.max(Math.hypot(vx, vy), 1e-4);
            const maxPx = eyeRingRadius * sc;
            const ratio = Math.min(1, vDist / maxPx);
            const clampedGx = (vx / vDist) * maxPx * ratio;
            const clampedGy = (vy / vDist) * maxPx * ratio;
            const l0 = toSkeletonCoords(eyeGlobal.x, eyeGlobal.y);
            const l1 = toSkeletonCoords(eyeGlobal.x + clampedGx, eyeGlobal.y + clampedGy);
            const ldx = l1.x - l0.x;
            const ldy = l1.y - l0.y;
            const lDist = Math.max(Math.hypot(ldx, ldy), 1e-4);
            const stepX = (ldx / lDist) * eyeMaxRange * ratio;
            const stepY = (ldy / lDist) * eyeMaxRange * ratio;

            eyeBones.forEach((b) => {
              const p = b.parent;
              if (!p) {
                b.x = (eyeInitX.get(b.data.name) ?? b.x) + stepX;
                b.y = (eyeInitY.get(b.data.name) ?? b.y) + stepY;
                return;
              }
              const det = p.a * p.d - p.b * p.c;
              if (Math.abs(det) < 1e-4) return;
              const bx = (p.d * stepX - p.b * stepY) / det;
              const by = (-p.c * stepX + p.a * stepY) / det;
              b.x = (eyeInitX.get(b.data.name) ?? b.x) + bx;
              b.y = (eyeInitY.get(b.data.name) ?? b.y) + by;
            });
            refreshSpineMesh(spine);
            updateEyeOverlay();
          };

          endEyeDrag = () => {
            if (!eyeDragging) return;
            eyeDragging = false;
            eyeActive = false;
            eyeKnob.cursor = 'grab';
            drawEyeRing();
            drawEyeKnob();
            setPointerClass(false);
            app.stage.off('globalpointermove', onEyeMove);
          };

          eyeKnob.on('pointerover', () => {
            if (!lockEyes) setPointerClass(true, 'eyes');
          });
          eyeKnob.on('pointerout', () => {
            if (!eyeDragging) setPointerClass(false);
          });
          eyeKnob.on('pointerdown', (e) => {
            if (lockEyes) return;
            e.stopPropagation();
            selector.unselect();
            setPointerClass(true, 'eyes');
            eyeActive = true;
            eyeDragging = true;
            eyeKnob.cursor = 'grabbing';
            drawEyeRing();
            drawEyeKnob();
            app.stage.on('globalpointermove', onEyeMove);
            app.stage.once('pointerup', endEyeDrag);
            app.stage.once('pointerupoutside', endEyeDrag);
          });
          eyeKnob.on('pointerup', endEyeDrag);
          eyeKnob.on('pointerupoutside', endEyeDrag);
          app.ticker.add(updateEyeOverlay);
          cleanupCallbacks.push(() => {
            app.ticker.remove(updateEyeOverlay);
            app.stage.off('globalpointermove', onEyeMove);
          });
        }

        selector.setCustomAnimationControlLocks = (handsLocked, eyesLocked, bodyLocked) => {
          lockHands = handsLocked;
          lockEyes = eyesLocked;
          lockBody = bodyLocked;
          ikGraphicsMap.forEach((g, name) => {
            const disabled = lockHands && handConstraints.has(name);
            g.eventMode = disabled ? 'none' : 'static';
            g.cursor = disabled ? 'default' : 'move';
            g.alpha = disabled ? 0.3 : 1;
          });
          if (lockEyes) {
            endEyeDrag();
            eyeActive = false;
            eyeKnob.eventMode = 'none';
            eyeKnob.cursor = 'default';
            eyeKnob.alpha = 0.3;
          } else {
            eyeKnob.eventMode = 'static';
            eyeKnob.cursor = 'grab';
            eyeKnob.alpha = 1;
          }
          drawEyeRing();
          drawEyeKnob();
          if (lockBody) {
            endNeckDrag();
            neckActive = false;
            neckHandle.eventMode = 'none';
            neckHandle.cursor = 'default';
            neckHandle.alpha = 0.3;
          } else {
            neckHandle.eventMode = 'static';
            neckHandle.cursor = 'grab';
            neckHandle.alpha = 1;
          }
          drawNeckHandle();
        };

        const onStagePointerDown = (e) => {
          const isIk = [...ikGraphicsMap.values()].some((g) => g === e.target);
          if (e.target !== neckHandle && neckActive) {
            neckActive = false;
            drawNeckHandle();
          }
          if (e.target !== eyeKnob && eyeActive) {
            eyeActive = false;
            drawEyeRing();
            drawEyeKnob();
          }
          if (!isIk) {
            selector.unselect();
          }
        };
        app.stage.on('pointerdown', onStagePointerDown);
        cleanupCallbacks.push(() => app.stage.off('pointerdown', onStagePointerDown));

        const characterWrapper = {
          spine,
          skeletonJson,
          pause: () => {},
          assetManager: {
            addAnimationToSpine: async (animName) => {
              const all = [
                ...(presetsRef.current.PRIMARY || []),
                ...(presetsRef.current.EXPRESSION || []),
                ...(presetsRef.current.HAND || []),
                ...(presetsRef.current.LEGS || []),
              ];
              const match = all.find(
                (p) => p.animation === animName || p.title?.replace(/\s+/g, '_') === animName
              );
              if (!match?.animation_url) {
                throw new Error(`No animation URL for ${animName}`);
              }
              return loadPresetAnimation(spine, skeletonJson, animName, match.animation_url);
            },
          },
        };

        editorRef.current = {
          app,
          layers: [{ character: characterWrapper }],
          pause: () => {},
          render: () => app.render(),
        };
        selectorRef.current = selector;
        setLoadState('SUCCESS');

        const ro = new ResizeObserver(() => {
          if (!destroyed && app) {
            app.resize();
          }
        });
        ro.observe(host);
        cleanupCallbacks.push(() => ro.disconnect());
      } catch (err) {
        console.error('Failed to initialize IK editor:', err);
        if (!destroyed) setLoadState('ERROR');
      }
    })();

    return () => {
      destroyed = true;
      cleanupCallbacks.forEach((fn) => fn());
      if (initialized && app) {
        try {
          app.destroy(true);
        } catch (err) {
          console.warn('Pixi cleanup warning:', err);
        }
      }
      editorRef.current = null;
      selectorRef.current = null;
    };
  }, [containerRef, editorRef, selectedCharacter, selectedPose, selectorRef, setInitialValues, setLoadState]);

  // Hide overlay handles during playback
  useEffect(() => {
    const overlay = selectorRef.current?.overLayContainer;
    if (!overlay) return;
    overlay.visible = !isPlaying;
    if (isPlaying) {
      selectorRef.current?.unselect?.();
    }
  }, [isPlaying, loadState, selectorRef]);

  // Handle dragging IK targets on window pointer events
  useEffect(() => {
    let lastX = 0;
    let lastY = 0;
    let draggingIk = false;
    let moved = false;

    const onPointerEvent = (e) => {
      if (isPanning || isSpacePressed) return;
      const selector = selectorRef.current;
      const editor = editorRef.current;
      const spine = editor?.layers?.[0]?.character?.spine;
      if (!selector || !editor || !spine) return;

      if (e.type === 'pointerdown') {
        const ikName = selector.selectedIkConstraintName;
        const isIkPointer = e.target?.classList?.contains('ik-animation-ik-pointer');
        draggingIk = Boolean(isIkPointer || ikName);
        moved = false;
        if (draggingIk && ikName) {
          const ik = findIkConstraint(spine.skeleton, ikName);
          if (ik) {
            ik.mix = 1;
            const active = new Set(
              getIkConstraints(spine.skeleton)
                .filter((c) => c.mix > 0)
                .map((c) => c.data.name)
            );
            setHandIkMix(spine.skeleton, true, active, 1);
          }
        }
        lastX = e.clientX;
        lastY = e.clientY;
      } else if (e.type === 'pointermove') {
        if (!draggingIk) return;
        const ikName = selector.selectedIkConstraintName;
        const ik = ikName ? findIkConstraint(spine.skeleton, ikName) : null;
        if (!ik?.target) return;

        const dxClient = e.clientX - lastX;
        const dyClient = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;

        const p0 = new Point();
        const p1 = new Point();
        editor.app.renderer.events.mapPositionToPoint(p0, lastX - dxClient, lastY - dyClient);
        editor.app.renderer.events.mapPositionToPoint(p1, lastX, lastY);

        const local0 = spine.toLocal(p0);
        const local1 = spine.toLocal(p1);
        const parent0 = ik.target.worldToParent({ x: local0.x, y: local0.y });
        const parent1 = ik.target.worldToParent({ x: local1.x, y: local1.y });
        const dx = parent1.x - parent0.x;
        const dy = parent1.y - parent0.y;

        ik.target.x += dx;
        ik.target.y += dy;
        moved = moved || dx !== 0 || dy !== 0;
        ik.mix = 1;
        const active = new Set(
          getIkConstraints(spine.skeleton)
            .filter((c) => c.mix > 0)
            .map((c) => c.data.name)
        );
        setHandIkMix(spine.skeleton, true, active, 1);
        refreshSpineMesh(spine);
      } else if (e.type === 'pointerup' || e.type === 'pointercancel') {
        const t = pointerPosition ?? 0;
        if (moved && keyFrames.includes(t)) {
          animationsStackRef.current[t] = captureIkPose(spine.skeleton);
          setKeyFrames((prev) => [...prev]);
        }
        draggingIk = false;
        moved = false;
        if (selector.selectedIkConstraintName) {
          selector.unselect();
        }
      }
    };

    window.addEventListener('pointerdown', onPointerEvent);
    window.addEventListener('pointermove', onPointerEvent);
    window.addEventListener('pointerup', onPointerEvent);
    window.addEventListener('pointercancel', onPointerEvent);
    return () => {
      window.removeEventListener('pointerdown', onPointerEvent);
      window.removeEventListener('pointermove', onPointerEvent);
      window.removeEventListener('pointerup', onPointerEvent);
      window.removeEventListener('pointercancel', onPointerEvent);
    };
  }, [
    animationsStackRef,
    editorRef,
    isPanning,
    isSpacePressed,
    keyFrames,
    pointerPosition,
    selectorRef,
    setKeyFrames,
  ]);

  return null;
};

export const IkCanvasViewport = ({ isPanning, onPanToggle, isSpacePressed }) => {
  const containerRef = useRef(null);
  const { loadState, isRecording } = useIkEditor();

  const panActive = isPanning || isSpacePressed;

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        backgroundColor: '#141517',
        overflow: 'hidden',
        cursor: panActive ? 'grab' : 'default',
      }}
    >
      <TransformWrapper
        initialScale={1}
        minScale={0.25}
        maxScale={20}
        limitToBounds={false}
        panning={{
          disabled: !panActive,
          excluded: ['ik-animation-ik-pointer'],
        }}
        wheel={{ step: 0.5, smoothStep: 0.012 }}
        onTransformed={(_, state) => {
          window.dispatchEvent(
            new CustomEvent('ik-zoom-resolution-update', {
              detail: { scale: state.scale },
            })
          );
        }}
      >
        <ViewportBridge
          containerRef={containerRef}
          isPanning={isPanning}
          isSpacePressed={isSpacePressed}
        />
        <TransformComponent
          wrapperStyle={{ width: '100%', height: '100%' }}
          contentStyle={{ width: '100%', height: '100%' }}
        >
          <div
            ref={containerRef}
            id="custom-animation-canvas-container"
            style={{
              position: 'relative',
              width: '100%',
              height: '100%',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
            }}
          />
        </TransformComponent>
        <CanvasViewControls
          isPanning={panActive}
          onPanToggle={onPanToggle}
          onResetCanvas={() =>
            window.dispatchEvent(new Event('ik-animation-mobile-reset-canvas'))
          }
          resetDisabled={isRecording}
        />
      </TransformWrapper>

      {loadState === 'LOADING' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <div className="ik-spinner" />
        </div>
      )}
    </div>
  );
};
