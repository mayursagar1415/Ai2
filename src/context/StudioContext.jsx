import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_CHARACTER, generateId, getDefaultPoseForCharacter } from '../utils/spineIkHelpers';

const StudioContext = createContext(null);

export const useStudio = () => {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used inside StudioProvider');
  return ctx;
};

export const STAGE_WIDTH = 853.3333333333334;
export const STAGE_HEIGHT = 480;

const createEmptyScene = (name = 'Scene 1') => ({
  id: generateId('scene'),
  name,
  duration: 10,
  backgroundColor: '#ffffff',
  layers: [],
});

export const StudioProvider = ({ children }) => {
  const stageCanvasRef = useRef(null);

  const [projectTitle, setProjectTitle] = useState('Untitled Project');
  const [scenes, setScenes] = useState(() => [createEmptyScene('Scene 1')]);
  const [currentSceneId, setCurrentSceneId] = useState(() => scenes[0]?.id);

  useEffect(() => {
    if (!currentSceneId && scenes[0]) {
      setCurrentSceneId(scenes[0].id);
    }
  }, [currentSceneId, scenes]);

  const [selectedLayerId, setSelectedLayerId] = useState(null);
  const [time, setTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [stageZoom, setStageZoom] = useState(0.85);
  const [panMode, setPanMode] = useState(false);

  const [leftTab, setLeftTab] = useState('characters'); // characters | media | templates | text
  const [leftDrawerOpen, setLeftDrawerOpen] = useState(false);
  const [rightPanel, setRightPanel] = useState(null); // null | replace | animate | control | props | speed | transform | adjust | transitions | asset-library | effects | music | sounds

  const [clipboardLayer, setClipboardLayer] = useState(null);

  const [ikModalState, setIkModalState] = useState({
    open: false,
    layerId: null,
    characterId: null,
    structureId: null,
  });

  const [customAnimations, setCustomAnimations] = useState({});

  const [characters, setCharacters] = useState([DEFAULT_CHARACTER]);
  const [structures, setStructures] = useState({});
  const [bgAssetsCatalog, setBgAssetsCatalog] = useState({
    SCENES: [],
    ASSET_LIBRARY: [],
    MUSIC: [],
    SOUND_EFFECTS: [],
    EFFECTS: [],
    BG: [],
  });
  const [catalogsLoaded, setCatalogsLoaded] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((text, tone = 'info') => {
    setToast({ text, tone });
    setTimeout(() => setToast(null), 2800);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/assets/rig/autodraft_rig_characters.json').then((r) => r.json()).catch(() => null),
      fetch('/assets/rig/autodraft_structures.json').then((r) => r.json()).catch(() => null),
      fetch('/assets/rig/autodraft_bg_assets.json').then((r) => r.json()).catch(() => null),
    ]).then(([charData, structData, bgData]) => {
      if (!active) return;
      if (Array.isArray(charData?.characters)) {
        const filtered = charData.characters.filter(
          (c) => c.id !== DEFAULT_CHARACTER.id && Array.isArray(c.poses) && c.poses.length > 0
        );
        setCharacters([DEFAULT_CHARACTER, ...filtered]);
      }
      if (structData && typeof structData === 'object') {
        setStructures(structData);
      }
      if (bgData?.items_by_type) {
        setBgAssetsCatalog({
          SCENES: bgData.items_by_type.SCENES ?? [],
          ASSET_LIBRARY: bgData.items_by_type.ASSET_LIBRARY ?? [],
          MUSIC: bgData.items_by_type.MUSIC ?? [],
          SOUND_EFFECTS: bgData.items_by_type.SOUND_EFFECTS ?? [],
          EFFECTS: bgData.items_by_type.EFFECTS ?? [],
          BG: bgData.items_by_type.BG ?? [],
        });
      }
      setCatalogsLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Starter character in Scene 1
  useEffect(() => {
    if (!catalogsLoaded) return;
    setScenes((prev) => {
      if (prev.length === 1 && prev[0].layers.length === 0) {
        const pose = getDefaultPoseForCharacter(DEFAULT_CHARACTER);
        const starterLayer = {
          id: generateId('char'),
          name: DEFAULT_CHARACTER.name,
          type: 'SPINE',
          characterId: DEFAULT_CHARACTER.id,
          structureId: pose.structure_id,
          pose,
          atlasUrl: pose.atlas_url,
          jsonUrl: pose.json_url,
          pngUrl: pose.png_url,
          ikUrl: pose.ik_url || null,
          x: STAGE_WIDTH / 2,
          y: STAGE_HEIGHT * 0.85,
          scale: 0.48,
          rotation: 0,
          flipX: false,
          opacity: 1,
          adjust: { hue: 0, saturation: 100, brightness: 100, contrast: 100, blur: 0, opacity: 100 },
          visible: true,
          locked: false,
          startTime: 0,
          duration: 10,
          pathEnabled: false,
          endPose: {
            x: STAGE_WIDTH * 0.72,
            y: STAGE_HEIGHT * 0.85,
            scale: 0.48,
            rotation: 0,
          },
          timeline: {
            animations: [
              {
                id: generateId('clip'),
                name: 'Idle',
                delay: 0,
                duration: 10,
                speed: 1,
                primary: null,
                expression: null,
                hands: null,
                legs: null,
                customFkData: null,
              },
            ],
          },
        };
        setSelectedLayerId(starterLayer.id);
        return [{ ...prev[0], layers: [starterLayer] }];
      }
      return prev;
    });
  }, [catalogsLoaded]);

  const currentScene = useMemo(
    () => scenes.find((s) => s.id === currentSceneId) || scenes[0],
    [scenes, currentSceneId]
  );

  const selectedLayer = useMemo(
    () => currentScene?.layers?.find((l) => l.id === selectedLayerId) || null,
    [currentScene, selectedLayerId]
  );

  const updateCurrentScene = useCallback(
    (updater) => {
      setScenes((prev) =>
        prev.map((s) => {
          if (s.id !== currentScene?.id) return s;
          return typeof updater === 'function' ? updater(s) : { ...s, ...updater };
        })
      );
    },
    [currentScene?.id]
  );

  const updateLayer = useCallback(
    (layerId, patch) => {
      updateCurrentScene((scene) => ({
        ...scene,
        layers: scene.layers.map((l) =>
          l.id === layerId ? (typeof patch === 'function' ? patch(l) : { ...l, ...patch }) : l
        ),
      }));
    },
    [updateCurrentScene]
  );

  const addCharacterToScene = useCallback(
    (charEntry, poseEntry) => {
      const pose = poseEntry || getDefaultPoseForCharacter(charEntry);
      if (!pose) return;
      const newLayer = {
        id: generateId('char'),
        name: charEntry.name || 'Character',
        type: 'SPINE',
        characterId: charEntry.id,
        structureId: pose.structure_id,
        pose,
        atlasUrl: pose.atlas_file || pose.atlas_url,
        jsonUrl: pose.json_file || pose.json_url,
        pngUrl: pose.atlas_png || pose.png_url,
        ikUrl: pose.ik_url || null,
        x: STAGE_WIDTH / 2 + (Math.random() * 60 - 30),
        y: STAGE_HEIGHT * 0.85,
        scale: 0.48,
        rotation: 0,
        flipX: false,
        opacity: 1,
        adjust: { hue: 0, saturation: 100, brightness: 100, contrast: 100, blur: 0, opacity: 100 },
        visible: true,
        locked: false,
        startTime: 0,
        duration: currentScene?.duration || 10,
        pathEnabled: false,
        endPose: {
          x: Math.min(STAGE_WIDTH - 80, STAGE_WIDTH / 2 + 160),
          y: STAGE_HEIGHT * 0.85,
          scale: 0.48,
          rotation: 0,
        },
        timeline: {
          animations: [
            {
              id: generateId('clip'),
              name: 'Idle',
              delay: 0,
              duration: currentScene?.duration || 10,
              speed: 1,
              primary: null,
              expression: null,
              hands: null,
              legs: null,
              customFkData: null,
            },
          ],
        },
      };
      updateCurrentScene((scene) => ({
        ...scene,
        layers: [...scene.layers, newLayer],
      }));
      setSelectedLayerId(newLayer.id);
      showToast(`Added ${charEntry.name}`);
    },
    [currentScene?.duration, showToast, updateCurrentScene]
  );

  const addMediaToScene = useCallback(
    (item, layerType = 'PROP') => {
      const isBg = layerType === 'BG' || item.category === 'Sky' || item.category === 'Ground';
      const newLayer = {
        id: generateId(layerType.toLowerCase()),
        name: item.title || item.name || 'Asset',
        type: isBg ? 'BG' : layerType,
        url: item.url,
        thumbnailUrl: item.thumbnail_url || item.url,
        x: STAGE_WIDTH / 2,
        y: STAGE_HEIGHT / 2,
        scaleX: isBg ? 1 : 0.45,
        scaleY: isBg ? 1 : 0.45,
        rotation: 0,
        flipX: false,
        opacity: 1,
        adjust: { hue: 0, saturation: 100, brightness: 100, contrast: 100, blur: 0, opacity: 100 },
        visible: true,
        locked: false,
        startTime: 0,
        duration: currentScene?.duration || 10,
        pathEnabled: false,
        endPose: { x: STAGE_WIDTH / 2 + 100, y: STAGE_HEIGHT / 2, scale: isBg ? 1 : 0.45, rotation: 0 },
      };
      updateCurrentScene((scene) => ({
        ...scene,
        layers: isBg ? [newLayer, ...scene.layers] : [...scene.layers, newLayer],
      }));
      setSelectedLayerId(newLayer.id);
      showToast(`Added ${newLayer.name}`);
    },
    [currentScene?.duration, showToast, updateCurrentScene]
  );

  const addAudioToScene = useCallback(
    (item, subtype = 'MUSIC') => {
      const newLayer = {
        id: generateId('audio'),
        name: item.title || 'Audio Track',
        type: 'AUDIO',
        subtype,
        url: item.url,
        startTime: Number(time.toFixed(2)),
        duration: Math.min(10, currentScene?.duration || 10),
        volume: 0.85,
        muted: false,
        visible: true,
        locked: false,
      };
      updateCurrentScene((scene) => ({
        ...scene,
        layers: [...scene.layers, newLayer],
      }));
      setSelectedLayerId(newLayer.id);
      showToast(`Added ${newLayer.name}`);
    },
    [currentScene?.duration, showToast, time, updateCurrentScene]
  );

  const addTextToScene = useCallback(
    (preset = {}) => {
      const newLayer = {
        id: generateId('text'),
        name: preset.name || 'Text Layer',
        type: 'TEXT',
        text: preset.text || 'Double-click or edit in Inspector',
        fontFamily: 'Inter, sans-serif',
        fontSize: preset.fontSize || 34,
        color: preset.color || '#111827',
        bgColor: preset.bgColor || 'transparent',
        bold: preset.bold ?? true,
        italic: preset.italic ?? false,
        align: 'center',
        x: STAGE_WIDTH / 2,
        y: STAGE_HEIGHT * 0.2,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        startTime: 0,
        duration: currentScene?.duration || 10,
      };
      updateCurrentScene((scene) => ({
        ...scene,
        layers: [...scene.layers, newLayer],
      }));
      setSelectedLayerId(newLayer.id);
      showToast('Added Text layer');
    },
    [currentScene?.duration, showToast, updateCurrentScene]
  );

  const deleteLayer = useCallback(
    (layerId) => {
      updateCurrentScene((scene) => ({
        ...scene,
        layers: scene.layers.filter((l) => l.id !== layerId),
      }));
      if (selectedLayerId === layerId) setSelectedLayerId(null);
    },
    [selectedLayerId, updateCurrentScene]
  );

  const duplicateLayer = useCallback(
    (layerId) => {
      const src = currentScene?.layers?.find((l) => l.id === layerId);
      if (!src) return;
      const copy = {
        ...JSON.parse(JSON.stringify(src)),
        id: generateId(src.type.toLowerCase()),
        name: `${src.name} Copy`,
        x: (src.x ?? STAGE_WIDTH / 2) + 28,
        y: (src.y ?? STAGE_HEIGHT / 2) + 12,
      };
      updateCurrentScene((scene) => ({
        ...scene,
        layers: [...scene.layers, copy],
      }));
      setSelectedLayerId(copy.id);
    },
    [currentScene?.layers, updateCurrentScene]
  );

  const splitLayerAtTime = useCallback(
    (layerId, splitTime) => {
      const src = currentScene?.layers?.find((l) => l.id === layerId);
      if (!src) return;
      const start = src.startTime ?? 0;
      const dur = src.duration ?? 10;
      if (splitTime <= start + 0.2 || splitTime >= start + dur - 0.2) {
        showToast('Move playhead inside the clip to split');
        return;
      }
      const firstDur = Number((splitTime - start).toFixed(2));
      const secondDur = Number((start + dur - splitTime).toFixed(2));
      const secondPart = {
        ...JSON.parse(JSON.stringify(src)),
        id: generateId(src.type.toLowerCase()),
        name: `${src.name} (2)`,
        startTime: Number(splitTime.toFixed(2)),
        duration: secondDur,
      };
      updateCurrentScene((scene) => ({
        ...scene,
        layers: scene.layers.flatMap((l) =>
          l.id === layerId ? [{ ...l, duration: firstDur }, secondPart] : [l]
        ),
      }));
      setSelectedLayerId(secondPart.id);
      showToast('Split clip at playhead');
    },
    [currentScene?.layers, showToast, updateCurrentScene]
  );

  const moveLayerOrder = useCallback(
    (layerId, dir) => {
      updateCurrentScene((scene) => {
        const idx = scene.layers.findIndex((l) => l.id === layerId);
        if (idx === -1) return scene;
        const nextIdx = dir === 'up' ? idx + 1 : idx - 1;
        if (nextIdx < 0 || nextIdx >= scene.layers.length) return scene;
        const next = [...scene.layers];
        [next[idx], next[nextIdx]] = [next[nextIdx], next[idx]];
        return { ...scene, layers: next };
      });
    },
    [updateCurrentScene]
  );

  const loadSceneTemplate = useCallback(
    async (sceneItem) => {
      try {
        showToast(`Loading scene "${sceneItem.title}"...`);
        const proxyUrl = sceneItem.url.startsWith('http')
          ? `/cdn-proxy/${sceneItem.url}`
          : sceneItem.url;
        const res = await fetch(proxyUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const rawScene = data?.scenes?.[0];
        if (!rawScene) throw new Error('Invalid scene JSON');

        const parsedLayers = [];
        let maxDur = 10;

        (rawScene.bgLayers || []).forEach((bg) => {
          if (bg.isDeleted) return;
          const anim = bg.timeline?.animations?.[0];
          const node = anim?.nodes?.[0] || {};
          const start = anim?.startTime ?? 0;
          const end = anim?.endTime ?? 10;
          maxDur = Math.max(maxDur, end);
          parsedLayers.push({
            id: bg.id || generateId('bg'),
            name: bg.name || 'Background',
            type: bg.effect ? 'EFFECT' : 'BG',
            url: bg.url,
            thumbnailUrl: bg.url,
            x: node.position?.x ?? STAGE_WIDTH / 2,
            y: node.position?.y ?? STAGE_HEIGHT / 2,
            scaleX: node.scaleX ?? 1,
            scaleY: node.scaleY ?? 1,
            rotation: node.rotation ?? 0,
            flipX: Boolean(node.flipX),
            opacity: anim?.opacity ?? 1,
            adjust: { hue: 0, saturation: 100, brightness: 100, contrast: 100, blur: 0, opacity: 100 },
            visible: bg.visible !== false,
            locked: false,
            startTime: start,
            duration: Math.max(1, end - start),
          });
        });

        (rawScene.layers || []).forEach((ch) => {
          if (ch.isDeleted || ch.type !== 'SPINE') return;
          const anim = ch.timeline?.animations?.[0];
          const node = anim?.nodes?.[0] || {};
          const dur = anim?.duration ?? 10;
          maxDur = Math.max(maxDur, (anim?.delay ?? 0) + dur);
          const charMatch = characters.find(
            (c) =>
              c.id === ch.characterStructure?.characterId ||
              c.name?.toLowerCase() === ch.name?.toLowerCase()
          );
          const structId = ch.characterStructure?.structureId || charMatch?.poses?.[0]?.structure_id;
          parsedLayers.push({
            id: ch.id || generateId('char'),
            name: ch.name || 'Character',
            type: 'SPINE',
            characterId: ch.characterStructure?.characterId || charMatch?.id || null,
            structureId: structId || null,
            pose: {
              structure_id: structId,
              atlas_url: ch.atlasUrl,
              json_url: ch.jsonUrl,
              png_url: ch.pngUrl,
              ik_url: ch.ikUrl || null,
            },
            atlasUrl: ch.atlasUrl,
            jsonUrl: ch.jsonUrl,
            pngUrl: ch.pngUrl,
            ikUrl: ch.ikUrl || null,
            x: node.position?.x ?? STAGE_WIDTH / 2,
            y: node.position?.y ?? STAGE_HEIGHT * 0.85,
            scale: typeof node.scale === 'number' ? node.scale : 0.45,
            rotation: node.rotation ?? 0,
            flipX: Boolean(node.flipX),
            opacity: anim?.opacity ?? 1,
            adjust: { hue: 0, saturation: 100, brightness: 100, contrast: 100, blur: 0, opacity: 100 },
            visible: ch.visible !== false,
            locked: false,
            startTime: anim?.delay ?? 0,
            duration: dur,
            pathEnabled: false,
            endPose: {
              x: (node.position?.x ?? STAGE_WIDTH / 2) + 120,
              y: node.position?.y ?? STAGE_HEIGHT * 0.85,
              scale: typeof node.scale === 'number' ? node.scale : 0.45,
              rotation: node.rotation ?? 0,
            },
            timeline: {
              animations: (ch.timeline?.animations || []).map((a) => ({
                id: a.id || generateId('clip'),
                name: a.name || 'Action',
                delay: a.delay ?? 0,
                duration: a.duration ?? 5,
                speed: a.speed ?? 1,
                primary: a.name || null,
                expression: a.secondary || null,
                hands: a.tertiary || null,
                legs: a.quaternary || null,
                customFkData: null,
              })),
            },
          });
        });

        (rawScene.audioLayers || []).forEach((au) => {
          if (au.isDeleted || !au.url) return;
          parsedLayers.push({
            id: au.id || generateId('audio'),
            name: au.name || 'Audio',
            type: 'AUDIO',
            subtype: 'MUSIC',
            url: au.url,
            startTime: au.startTime ?? 0,
            duration: au.duration ?? 10,
            volume: au.volume ?? 0.85,
            muted: false,
            visible: true,
            locked: false,
          });
        });

        updateCurrentScene((scene) => ({
          ...scene,
          name: sceneItem.title || scene.name,
          duration: Math.min(120, Math.max(10, Math.ceil(maxDur))),
          layers: parsedLayers,
        }));
        setSelectedLayerId(parsedLayers[0]?.id || null);
        setTime(0);
        setIsPlaying(false);
        showToast(`Loaded scene "${sceneItem.title}" (${parsedLayers.length} layers)`);
      } catch (err) {
        console.error('Failed to load scene template:', err);
        showToast(`Failed to load scene: ${err.message}`, 'error');
      }
    },
    [characters, showToast, updateCurrentScene]
  );

  const addScene = useCallback(() => {
    const next = createEmptyScene(`Scene ${scenes.length + 1}`);
    setScenes((prev) => [...prev, next]);
    setCurrentSceneId(next.id);
    setSelectedLayerId(null);
    setTime(0);
    setIsPlaying(false);
  }, [scenes.length]);

  const loadProjectFromUrl = useCallback(
    async (url) => {
      try {
        showToast('Loading 4-minute story project...');
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!Array.isArray(data?.scenes) || data.scenes.length === 0) {
          throw new Error('Invalid project JSON');
        }
        setIsPlaying(false);
        setProjectTitle(data.title || 'Loaded Project');
        setScenes(data.scenes);
        setCurrentSceneId(data.scenes[0].id);
        setSelectedLayerId(null);
        setTime(0);
        showToast(`Loaded "${data.title}" (${data.scenes.length} scenes)`);
        return data;
      } catch (err) {
        showToast(`Failed to load project: ${err.message}`, 'error');
        return null;
      }
    },
    [showToast]
  );

  const openIkEditorForLayer = useCallback((layer) => {
    if (!layer || layer.type !== 'SPINE') return;
    setIsPlaying(false);
    setIkModalState({
      open: true,
      layerId: layer.id,
      characterId: layer.characterId,
      structureId: layer.structureId,
    });
  }, []);

  const closeIkEditor = useCallback(() => {
    setIkModalState((prev) => ({ ...prev, open: false }));
  }, []);

  const handleSaveBakedAnimation = useCallback(
    (baked) => {
      const targetLayerId = ikModalState.layerId;
      const targetLayer = currentScene?.layers?.find((l) => l.id === targetLayerId);
      const structId = String(
        baked.structureId || targetLayer?.structureId || ikModalState.structureId || 'custom'
      );
      const customEntry = {
        id: generateId('custom_ik'),
        name: baked.name,
        duration: baked.duration || 3,
        animationData: baked.animationData,
        createdAt: Date.now(),
      };

      setCustomAnimations((prev) => ({
        ...prev,
        [structId]: [customEntry, ...(prev[structId] || [])],
      }));

      if (targetLayer) {
        updateLayer(targetLayer.id, (layer) => {
          const prevClips = layer.timeline?.animations || [];
          const firstClip = prevClips[0] || {
            id: generateId('clip'),
            delay: 0,
            duration: layer.duration || 10,
            speed: 1,
          };
          const updatedClip = {
            ...firstClip,
            name: customEntry.name,
            duration: Math.max(firstClip.duration || 5, customEntry.duration),
            primary: customEntry.name,
            customFkData: customEntry.animationData,
          };
          return {
            ...layer,
            timeline: {
              ...layer.timeline,
              animations: [updatedClip, ...prevClips.slice(1)],
            },
          };
        });
      }

      setIkModalState((prev) => ({ ...prev, open: false }));
      showToast(`Saved "${customEntry.name}" to character timeline!`);
    },
    [currentScene?.layers, ikModalState.layerId, ikModalState.structureId, showToast, updateLayer]
  );

  useEffect(() => {
    if (!isPlaying) return undefined;
    let raf = 0;
    let last = performance.now();
    const maxDur = currentScene?.duration || 10;

    const tick = (now) => {
      const dt = ((now - last) / 1000) * playbackSpeed;
      last = now;
      setTime((prev) => {
        const next = prev + dt;
        return next >= maxDur ? 0 : next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, playbackSpeed, currentScene?.duration]);

  const value = {
    stageCanvasRef,
    projectTitle,
    setProjectTitle,
    scenes,
    setScenes,
    currentScene,
    currentSceneId,
    setCurrentSceneId,
    addScene,
    updateCurrentScene,
    selectedLayerId,
    setSelectedLayerId,
    selectedLayer,
    updateLayer,
    addCharacterToScene,
    addMediaToScene,
    addAudioToScene,
    addTextToScene,
    deleteLayer,
    duplicateLayer,
    splitLayerAtTime,
    moveLayerOrder,
    clipboardLayer,
    setClipboardLayer,
    loadSceneTemplate,
    loadProjectFromUrl,
    time,
    setTime,
    isPlaying,
    setIsPlaying,
    playbackSpeed,
    setPlaybackSpeed,
    stageZoom,
    setStageZoom,
    panMode,
    setPanMode,
    leftTab,
    setLeftTab,
    leftDrawerOpen,
    setLeftDrawerOpen,
    rightPanel,
    setRightPanel,
    ikModalState,
    openIkEditorForLayer,
    closeIkEditor,
    customAnimations,
    handleSaveBakedAnimation,
    characters,
    structures,
    bgAssetsCatalog,
    catalogsLoaded,
    toast,
    showToast,
  };

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
};
