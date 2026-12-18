import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Box,
  ChevronRight,
  Gauge,
  Glasses,
  Layers,
  Move,
  Music,
  Palette,
  Play,
  RefreshCw,
  Search,
  Sliders,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { STAGE_HEIGHT, STAGE_WIDTH, useStudio } from '../../context/StudioContext';

const toProxy = (url) => (url && url.startsWith('http') ? `/cdn-proxy/${url}` : url);

const CHAR_RIGHT_TABS = [
  { id: 'replace', label: 'Replace', Icon: RefreshCw },
  { id: 'animate', label: 'Animate', Icon: Sparkles },
  { id: 'control', label: 'Control', Icon: Sliders },
  { id: 'props', label: 'Props', Icon: Glasses },
  { id: 'speed', label: 'Speed', Icon: Gauge },
  { id: 'transform', label: 'Transform', Icon: Move },
  { id: 'adjust', label: 'Adjust', Icon: Palette },
  { id: 'transitions', label: 'Transitions', Icon: ArrowLeftRight },
];

const SCENE_RIGHT_TABS = [
  { id: 'asset-library', label: 'Asset Library', Icon: Box },
  { id: 'effects', label: 'Effects', Icon: Sparkles },
  { id: 'music', label: 'Music', Icon: Music },
  { id: 'sounds', label: 'Sounds', Icon: Volume2 },
  { id: 'layers', label: 'Layers', Icon: Layers },
];

export const StudioRightInspector = () => {
  const {
    currentScene,
    selectedLayer,
    selectedLayerId,
    setSelectedLayerId,
    updateLayer,
    rightPanel,
    setRightPanel,
    structures,
    characters,
    bgAssetsCatalog,
    customAnimations,
    addMediaToScene,
    addAudioToScene,
    openIkEditorForLayer,
  } = useStudio();

  const [query, setQuery] = useState('');
  const [assetCategory, setAssetCategory] = useState('All');
  const [previewUrl, setPreviewUrl] = useState(null);
  const previewAudioRef = useRef(null);

  const isChar = selectedLayer?.type === 'SPINE';
  const railTabs = isChar ? CHAR_RIGHT_TABS : SCENE_RIGHT_TABS;

  const activeClip = selectedLayer?.timeline?.animations?.[0] || {};
  const structId = selectedLayer?.structureId;
  const structAnims = structId ? structures[String(structId)]?.animations : null;
  const savedCustomList = structId ? customAnimations[String(structId)] || [] : [];
  const charEntry = isChar ? characters.find((c) => c.id === selectedLayer.characterId) : null;

  const updateClipField = (patch) => {
    if (!selectedLayer) return;
    const clips = selectedLayer.timeline?.animations || [];
    const first = clips[0] || {
      id: 'clip_0',
      name: 'Idle',
      delay: 0,
      duration: selectedLayer.duration || 10,
      speed: 1,
    };
    updateLayer(selectedLayer.id, {
      timeline: {
        ...selectedLayer.timeline,
        animations: [{ ...first, ...patch }, ...clips.slice(1)],
      },
    });
  };

  const assetCategories = useMemo(() => {
    const cats = new Set(['All']);
    (bgAssetsCatalog.ASSET_LIBRARY || []).forEach((item) => {
      if (item.category) cats.add(item.category);
    });
    return [...cats];
  }, [bgAssetsCatalog.ASSET_LIBRARY]);

  const filteredAssets = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = bgAssetsCatalog.ASSET_LIBRARY || [];
    if (assetCategory !== 'All') list = list.filter((a) => a.category === assetCategory);
    if (q) list = list.filter((a) => (a.title || '').toLowerCase().includes(q));
    return list.slice(0, 100);
  }, [assetCategory, bgAssetsCatalog.ASSET_LIBRARY, query]);

  const filteredEffects = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = bgAssetsCatalog.EFFECTS || [];
    return (q ? list.filter((e) => (e.title || '').toLowerCase().includes(q)) : list).slice(0, 100);
  }, [bgAssetsCatalog.EFFECTS, query]);

  const filteredMusic = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = bgAssetsCatalog.MUSIC || [];
    return (q ? list.filter((a) => (a.title || '').toLowerCase().includes(q)) : list).slice(0, 100);
  }, [bgAssetsCatalog.MUSIC, query]);

  const filteredSounds = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = bgAssetsCatalog.SOUND_EFFECTS || [];
    return (q ? list.filter((a) => (a.title || '').toLowerCase().includes(q)) : list).slice(0, 100);
  }, [bgAssetsCatalog.SOUND_EFFECTS, query]);

  const filteredChars = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? characters.filter((c) => (c.name || '').toLowerCase().includes(q))
      : characters;
    return list.slice(0, 80);
  }, [characters, query]);

  const toggleAudioPreview = (url) => {
    const proxied = toProxy(url);
    if (previewUrl === proxied) {
      previewAudioRef.current?.pause();
      setPreviewUrl(null);
      return;
    }
    if (!previewAudioRef.current) previewAudioRef.current = new Audio();
    previewAudioRef.current.src = proxied;
    previewAudioRef.current.play().catch(() => {});
    previewAudioRef.current.onended = () => setPreviewUrl(null);
    setPreviewUrl(proxied);
  };

  const adj = selectedLayer?.adjust || {
    hue: 0,
    saturation: 100,
    brightness: 100,
    contrast: 100,
    blur: 0,
    opacity: 100,
  };

  const updateAdjust = (key, val) => {
    if (!selectedLayer) return;
    updateLayer(selectedLayer.id, {
      adjust: { ...adj, [key]: val },
    });
  };

  const activeTabInfo = railTabs.find((t) => t.id === rightPanel);

  return (
    <div className="studio-right-shell">
      {rightPanel && activeTabInfo && (
        <aside className="studio-right-drawer">
          <div className="studio-drawer-header">
            <span className="studio-drawer-title">{activeTabInfo.label}</span>
            <button
              type="button"
              className="studio-icon-btn"
              onClick={() => setRightPanel(null)}
              title="Close Panel"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="studio-drawer-body">
            {/* CHARACTER PANELS */}
            {rightPanel === 'replace' && isChar && (
              <>
                <div className="studio-drawer-search" style={{ padding: '0 0 8px' }}>
                  <Search size={14} className="studio-search-icon" style={{ left: 10, top: 9 }} />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search character..."
                  />
                </div>
                <div className="studio-grid-2">
                  {filteredChars.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      className="studio-card"
                      onClick={() => {
                        const p = ch.poses?.[0];
                        if (!p) return;
                        updateLayer(selectedLayer.id, {
                          name: ch.name,
                          characterId: ch.id,
                          structureId: p.structure_id,
                          pose: p,
                          atlasUrl: p.atlas_url,
                          jsonUrl: p.json_url,
                          pngUrl: p.png_url,
                          ikUrl: p.ik_url || null,
                        });
                      }}
                    >
                      <div className="studio-card-thumb">
                        <img
                          src={toProxy(ch.thumbnail_url || ch.poses?.[0]?.png_url)}
                          alt={ch.name}
                          loading="lazy"
                        />
                      </div>
                      <div className="studio-card-label">{ch.name}</div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {rightPanel === 'animate' && isChar && (
              <div className="studio-inspector-sections">
                <button
                  type="button"
                  className="studio-ik-launch-card"
                  onClick={() => openIkEditorForLayer(selectedLayer)}
                >
                  <Sparkles size={16} />
                  <div>
                    <strong>Open Anim IK Editor</strong>
                    <span>Custom pose & bake to timeline</span>
                  </div>
                </button>

                {charEntry?.poses?.length > 1 && (
                  <div className="studio-ins-field">
                    <label>Angle / Pose</label>
                    <select
                      value={selectedLayer.structureId || ''}
                      onChange={(e) => {
                        const p = charEntry.poses.find(
                          (x) => String(x.structure_id) === e.target.value
                        );
                        if (p) {
                          updateLayer(selectedLayer.id, {
                            structureId: p.structure_id,
                            pose: p,
                            atlasUrl: p.atlas_url,
                            jsonUrl: p.json_url,
                            pngUrl: p.png_url,
                            ikUrl: p.ik_url || null,
                          });
                        }
                      }}
                    >
                      {charEntry.poses.map((p) => (
                        <option key={p.id || p.structure_id} value={p.structure_id}>
                          {p.pose || p.name || `Pose ${p.structure_id}`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {savedCustomList.length > 0 && (
                  <div className="studio-ins-field">
                    <label>Custom IK Animations</label>
                    <select
                      value={activeClip.customFkData ? activeClip.name : ''}
                      onChange={(e) => {
                        const found = savedCustomList.find((c) => c.name === e.target.value);
                        if (found) {
                          updateClipField({
                            name: found.name,
                            primary: found.name,
                            customFkData: found.animationData,
                          });
                        }
                      }}
                    >
                      <option value="">-- Select Custom IK --</option>
                      {savedCustomList.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="studio-ins-field">
                  <label>Action</label>
                  <select
                    value={activeClip.customFkData ? '' : activeClip.primary || ''}
                    onChange={(e) =>
                      updateClipField({
                        primary: e.target.value || null,
                        name: e.target.value || 'Idle',
                        customFkData: null,
                      })
                    }
                  >
                    <option value="">None (Idle)</option>
                    {(structAnims?.PRIMARY || []).map((a) => {
                      const label = typeof a === 'string' ? a : a.title;
                      return (
                        <option key={label} value={label}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>
            )}

            {rightPanel === 'control' && isChar && (
              <div className="studio-inspector-sections">
                <div className="studio-ins-field">
                  <label>Facial Expression</label>
                  <select
                    value={activeClip.expression || ''}
                    onChange={(e) =>
                      updateClipField({
                        expression: e.target.value || null,
                        customFkData: null,
                      })
                    }
                  >
                    <option value="">None</option>
                    {(structAnims?.EXPRESSION || []).map((a) => {
                      const label = typeof a === 'string' ? a : a.title;
                      return (
                        <option key={label} value={label}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="studio-ins-field">
                  <label>Hand Part</label>
                  <select
                    value={activeClip.hands || ''}
                    onChange={(e) =>
                      updateClipField({
                        hands: e.target.value || null,
                        customFkData: null,
                      })
                    }
                  >
                    <option value="">None</option>
                    {(structAnims?.HAND || []).map((a) => {
                      const label = typeof a === 'string' ? a : a.title;
                      return (
                        <option key={label} value={label}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="studio-ins-field">
                  <label>Leg Part</label>
                  <select
                    value={activeClip.legs || ''}
                    onChange={(e) =>
                      updateClipField({
                        legs: e.target.value || null,
                        customFkData: null,
                      })
                    }
                  >
                    <option value="">None</option>
                    {(structAnims?.LEGS || []).map((a) => {
                      const label = typeof a === 'string' ? a : a.title;
                      return (
                        <option key={label} value={label}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>
            )}

            {rightPanel === 'speed' && isChar && (
              <div className="studio-ins-field">
                <label>Adjust Speed ({(activeClip.speed ?? 1).toFixed(2)}x)</label>
                <input
                  type="range"
                  min={0.5}
                  max={4}
                  step={0.1}
                  value={activeClip.speed ?? 1}
                  onChange={(e) => updateClipField({ speed: Number(e.target.value) })}
                />
              </div>
            )}

            {rightPanel === 'transform' && selectedLayer && (
              <div className="studio-inspector-sections">
                <div className="studio-ins-field">
                  <label>X ({Math.round(selectedLayer.x ?? 0)})</label>
                  <input
                    type="range"
                    min={0}
                    max={STAGE_WIDTH}
                    value={Math.round(selectedLayer.x ?? STAGE_WIDTH / 2)}
                    onChange={(e) => updateLayer(selectedLayer.id, { x: Number(e.target.value) })}
                  />
                </div>
                <div className="studio-ins-field">
                  <label>Y ({Math.round(selectedLayer.y ?? 0)})</label>
                  <input
                    type="range"
                    min={0}
                    max={STAGE_HEIGHT}
                    value={Math.round(selectedLayer.y ?? STAGE_HEIGHT / 2)}
                    onChange={(e) => updateLayer(selectedLayer.id, { y: Number(e.target.value) })}
                  />
                </div>
                <div className="studio-ins-field">
                  <label>
                    Scale ({Number((selectedLayer.scale ?? selectedLayer.scaleX ?? 1).toFixed(2))})
                  </label>
                  <input
                    type="range"
                    min={0.1}
                    max={2.5}
                    step={0.02}
                    value={selectedLayer.scale ?? selectedLayer.scaleX ?? 1}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (isChar) updateLayer(selectedLayer.id, { scale: v });
                      else updateLayer(selectedLayer.id, { scaleX: v, scaleY: v });
                    }}
                  />
                </div>
                <div className="studio-ins-field">
                  <label>Rotation ({Math.round(selectedLayer.rotation ?? 0)}°)</label>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={Math.round(selectedLayer.rotation ?? 0)}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { rotation: Number(e.target.value) })
                    }
                  />
                </div>
              </div>
            )}

            {rightPanel === 'adjust' && selectedLayer && (
              <div className="studio-inspector-sections">
                <div className="studio-ins-field">
                  <label>Hue ({adj.hue}°)</label>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={adj.hue}
                    onChange={(e) => updateAdjust('hue', Number(e.target.value))}
                  />
                </div>
                <div className="studio-ins-field">
                  <label>Saturation ({adj.saturation}%)</label>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    value={adj.saturation}
                    onChange={(e) => updateAdjust('saturation', Number(e.target.value))}
                  />
                </div>
                <div className="studio-ins-field">
                  <label>Brightness ({adj.brightness}%)</label>
                  <input
                    type="range"
                    min={20}
                    max={200}
                    value={adj.brightness}
                    onChange={(e) => updateAdjust('brightness', Number(e.target.value))}
                  />
                </div>
                <div className="studio-ins-field">
                  <label>Contrast ({adj.contrast}%)</label>
                  <input
                    type="range"
                    min={20}
                    max={200}
                    value={adj.contrast}
                    onChange={(e) => updateAdjust('contrast', Number(e.target.value))}
                  />
                </div>
                <div className="studio-ins-field">
                  <label>Opacity ({adj.opacity}%)</label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={adj.opacity}
                    onChange={(e) => updateAdjust('opacity', Number(e.target.value))}
                  />
                </div>
              </div>
            )}

            {rightPanel === 'props' && isChar && (
              <div className="studio-empty-hint">
                Select any item from <strong>Asset Library</strong> (when nothing is selected) to add props to your scene.
              </div>
            )}

            {rightPanel === 'transitions' && (
              <div className="studio-inspector-sections">
                <button
                  type="button"
                  className="studio-btn-primary"
                  onClick={() => updateLayer(selectedLayer.id, { pathEnabled: !selectedLayer.pathEnabled })}
                >
                  {selectedLayer.pathEnabled ? 'Disable A-to-B Path' : 'Enable A-to-B Path'}
                </button>
              </div>
            )}

            {/* SCENE / ASSET PANELS */}
            {rightPanel === 'asset-library' && (
              <>
                <div className="studio-drawer-search" style={{ padding: '0 0 8px' }}>
                  <Search size={14} className="studio-search-icon" style={{ left: 10, top: 9 }} />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search Assets..."
                  />
                </div>
                <div className="studio-chip-row">
                  {assetCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`studio-chip ${assetCategory === cat ? 'active' : ''}`}
                      onClick={() => setAssetCategory(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="studio-grid-2">
                  {filteredAssets.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="studio-card"
                      onClick={() => addMediaToScene(item, 'PROP')}
                    >
                      <div className="studio-card-thumb">
                        <img src={toProxy(item.thumbnail_url || item.url)} alt={item.title} loading="lazy" />
                      </div>
                      <div className="studio-card-label">{item.title}</div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {rightPanel === 'effects' && (
              <>
                <div className="studio-drawer-search" style={{ padding: '0 0 8px' }}>
                  <Search size={14} className="studio-search-icon" style={{ left: 10, top: 9 }} />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search Effects..."
                  />
                </div>
                <div className="studio-grid-2">
                  {filteredEffects.map((eff) => (
                    <button
                      key={eff.id}
                      type="button"
                      className="studio-card"
                      onClick={() => addMediaToScene(eff, 'EFFECT')}
                    >
                      <div className="studio-card-thumb">
                        <img src={toProxy(eff.thumbnail_url || eff.url)} alt={eff.title} loading="lazy" />
                      </div>
                      <div className="studio-card-label">{eff.title}</div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {(rightPanel === 'music' || rightPanel === 'sounds') && (
              <>
                <div className="studio-drawer-search" style={{ padding: '0 0 8px' }}>
                  <Search size={14} className="studio-search-icon" style={{ left: 10, top: 9 }} />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={rightPanel === 'music' ? 'Search Music...' : 'Search Sound Effects...'}
                  />
                </div>
                <div className="studio-audio-list">
                  {(rightPanel === 'music' ? filteredMusic : filteredSounds).map((au) => {
                    const playing = previewUrl === toProxy(au.url);
                    return (
                      <div key={au.id} className="studio-audio-row">
                        <button
                          type="button"
                          className="studio-icon-btn"
                          onClick={() => toggleAudioPreview(au.url)}
                        >
                          {playing ? <Square size={12} /> : <Play size={12} />}
                        </button>
                        <span className="studio-audio-name">{au.title}</span>
                        <button
                          type="button"
                          className="studio-audio-add"
                          onClick={() => addAudioToScene(au, rightPanel === 'music' ? 'MUSIC' : 'SFX')}
                        >
                          + Add
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {rightPanel === 'layers' && (
              <div className="studio-layers-list">
                {[...(currentScene?.layers || [])].reverse().map((l) => (
                  <div
                    key={l.id}
                    className={`studio-layer-item ${l.id === selectedLayerId ? 'active' : ''}`}
                    onClick={() => setSelectedLayerId(l.id)}
                  >
                    <span className="studio-layer-badge">{l.type}</span>
                    <span className="studio-layer-name">{l.name}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      )}

      <nav className="studio-right-rail">
        {railTabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            className={`studio-rail-btn ${rightPanel === id ? 'active' : ''}`}
            onClick={() => setRightPanel((prev) => (prev === id ? null : id))}
          >
            <Icon size={18} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
};
