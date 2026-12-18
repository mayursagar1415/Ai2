import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Clapperboard,
  FolderOpen,
  Search,
  Sparkles,
  Type,
  Upload,
  User,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';

const LEFT_TABS = [
  { id: 'characters', label: 'Character', Icon: User },
  { id: 'media', label: 'Media', Icon: FolderOpen },
  { id: 'templates', label: 'Templates', Icon: Clapperboard },
  { id: 'anim-ik', label: 'Anim IK', Icon: Sparkles },
  { id: 'text', label: 'Text', Icon: Type },
];

const toProxy = (url) => (url && url.startsWith('http') ? `/cdn-proxy/${url}` : url);

export const StudioLeftRail = () => {
  const {
    leftTab,
    setLeftTab,
    leftDrawerOpen,
    setLeftDrawerOpen,
    characters,
    bgAssetsCatalog,
    addCharacterToScene,
    addMediaToScene,
    addAudioToScene,
    addTextToScene,
    loadSceneTemplate,
    selectedLayer,
    openIkEditorForLayer,
    currentScene,
  } = useStudio();

  const [query, setQuery] = useState('');
  const [mediaSubTab, setMediaSubTab] = useState('Asset');
  const [uploadedMedia, setUploadedMedia] = useState([]);
  const fileInputRef = useRef(null);

  const filteredCharacters = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? characters.filter((c) => (c.name || '').toLowerCase().includes(q))
      : characters;
    return list.slice(0, 120);
  }, [characters, query]);

  const filteredScenes = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = bgAssetsCatalog.SCENES || [];
    return (q ? list.filter((s) => (s.title || '').toLowerCase().includes(q)) : list).slice(0, 120);
  }, [bgAssetsCatalog.SCENES, query]);

  const handleLocalUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objUrl = URL.createObjectURL(file);
    const kind = file.type.startsWith('audio/') ? 'Audio' : 'Asset';
    const item = { id: Date.now(), title: file.name, url: objUrl, kind };
    setUploadedMedia((prev) => [item, ...prev]);
    if (kind === 'Audio') {
      addAudioToScene(item, 'SFX');
    } else {
      addMediaToScene(item, 'PROP');
    }
    e.target.value = '';
  };

  return (
    <div className="studio-left-shell">
      <nav className="studio-left-rail">
        {LEFT_TABS.map(({ id, label, Icon }) => {
          const active = leftDrawerOpen && leftTab === id;
          return (
            <button
              key={id}
              type="button"
              className={`studio-rail-btn ${active ? 'active' : ''}`}
              onClick={() => {
                if (id === 'anim-ik') {
                  const target =
                    selectedLayer?.type === 'SPINE'
                      ? selectedLayer
                      : currentScene?.layers?.find((l) => l.type === 'SPINE');
                  if (target) {
                    openIkEditorForLayer(target);
                  } else {
                    setLeftTab('characters');
                    setLeftDrawerOpen(true);
                  }
                  return;
                }
                if (leftTab === id) {
                  setLeftDrawerOpen((v) => !v);
                } else {
                  setLeftTab(id);
                  setLeftDrawerOpen(true);
                }
              }}
            >
              <Icon size={18} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {leftDrawerOpen && (
        <aside className="studio-left-drawer">
          <div className="studio-drawer-header">
            <span className="studio-drawer-title">
              {LEFT_TABS.find((t) => t.id === leftTab)?.label || 'Library'}
            </span>
            <button
              type="button"
              className="studio-icon-btn"
              onClick={() => setLeftDrawerOpen(false)}
              title="Close Drawer"
            >
              <ChevronLeft size={16} />
            </button>
          </div>

          {(leftTab === 'characters' || leftTab === 'templates') && (
            <div className="studio-drawer-search">
              <Search size={14} className="studio-search-icon" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  leftTab === 'templates' ? 'Search Scenes...' : 'Search Characters...'
                }
              />
            </div>
          )}

          <div className="studio-drawer-body">
            {leftTab === 'characters' && (
              <>
                <div className="studio-drawer-meta">
                  Showing {filteredCharacters.length} of {characters.length} characters
                </div>
                <div className="studio-grid-2">
                  {filteredCharacters.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      className="studio-card"
                      onClick={() => addCharacterToScene(ch)}
                      title={`Add ${ch.name}`}
                    >
                      <div className="studio-card-thumb">
                        <img
                          src={toProxy(ch.thumbnail_url || ch.poses?.[0]?.png_url)}
                          alt={ch.name}
                          loading="lazy"
                          onError={(e) => {
                            const fallback = toProxy(ch.poses?.[0]?.png_url);
                            if (fallback && e.currentTarget.src !== fallback) {
                              e.currentTarget.src = fallback;
                            }
                          }}
                        />
                      </div>
                      <div className="studio-card-label">{ch.name}</div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {leftTab === 'media' && (
              <>
                <div className="studio-chip-row">
                  {['Asset', 'Audio'].map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      className={`studio-chip ${mediaSubTab === tab ? 'active' : ''}`}
                      onClick={() => setMediaSubTab(tab)}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="studio-btn-primary"
                  style={{ width: '100%', justifyContent: 'center', marginBottom: 12 }}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={14} />
                  <span>Upload {mediaSubTab}</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={mediaSubTab === 'Audio' ? 'audio/*' : 'image/*,video/*'}
                  style={{ display: 'none' }}
                  onChange={handleLocalUpload}
                />
                <div className="studio-drawer-meta">
                  Supports: PNG, JPEG, WEBP, GIF, MP4, MP3
                </div>
                <div className="studio-grid-2">
                  {uploadedMedia
                    .filter((m) => m.kind === mediaSubTab)
                    .map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="studio-card"
                        onClick={() =>
                          item.kind === 'Audio'
                            ? addAudioToScene(item, 'SFX')
                            : addMediaToScene(item, 'PROP')
                        }
                      >
                        <div className="studio-card-thumb">
                          {item.kind === 'Asset' ? (
                            <img src={item.url} alt={item.title} />
                          ) : (
                            <span style={{ fontSize: 11 }}>Audio</span>
                          )}
                        </div>
                        <div className="studio-card-label">{item.title}</div>
                      </button>
                    ))}
                </div>
              </>
            )}

            {leftTab === 'templates' && (
              <>
                <div className="studio-drawer-meta">
                  {bgAssetsCatalog.SCENES.length} Scene Templates
                </div>
                <div className="studio-grid-2">
                  {filteredScenes.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      className="studio-card"
                      onClick={() => loadSceneTemplate(sc)}
                      title={`Load scene ${sc.title}`}
                    >
                      <div className="studio-card-thumb landscape">
                        <img
                          src={toProxy(sc.thumbnail_url || sc.url)}
                          alt={sc.title}
                          loading="lazy"
                        />
                      </div>
                      <div className="studio-card-label">{sc.title}</div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {leftTab === 'text' && (
              <div className="studio-text-presets">
                <button
                  type="button"
                  className="studio-text-preset-btn"
                  onClick={() =>
                    addTextToScene({
                      name: 'Heading',
                      text: 'Scene Title',
                      fontSize: 44,
                      bold: true,
                    })
                  }
                >
                  <span style={{ fontSize: 20, fontWeight: 700 }}>Add Text</span>
                </button>
                <button
                  type="button"
                  className="studio-text-preset-btn"
                  onClick={() =>
                    addTextToScene({
                      name: 'Dialogue',
                      text: '"Hello! Welcome to Animation Studio."',
                      fontSize: 24,
                      color: '#ffffff',
                      bgColor: 'rgba(0,0,0,0.65)',
                    })
                  }
                >
                  <span style={{ fontSize: 15, fontWeight: 500 }}>Add Dialogue Caption</span>
                </button>
                <button
                  type="button"
                  className="studio-text-preset-btn"
                  onClick={() =>
                    addTextToScene({
                      name: 'Subtitle',
                      text: 'Narrator subtitle text...',
                      fontSize: 20,
                      color: '#fde047',
                    })
                  }
                >
                  <span style={{ fontSize: 13, color: '#fde047' }}>Add Yellow Subtitle</span>
                </button>
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
};
