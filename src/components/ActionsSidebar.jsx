import React, { useEffect, useState } from 'react';
import { Search, Users } from 'lucide-react';
import { useIkEditor } from '../context/IkEditorContext';
import { toProxyUrl } from '../utils/spineIkHelpers';

const RunningFigureIcon = ({ size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="14" cy="4.5" r="2" />
    <path d="M9 11l3-3 3 2 3-1" />
    <path d="M12 8l-2 6 4 2 2 5" />
    <path d="M10 14l-4 4-2-1" />
  </svg>
);

export const ActionsSidebar = ({
  activePanel,
  onPanelChange,
  selectedActions,
  onSelectAction,
}) => {
  const [activeTab, setActiveTab] = useState('expression');
  const [search, setSearch] = useState('');
  const [charSearch, setCharSearch] = useState('');
  const {
    presets,
    characters,
    selectedCharacter,
    selectedPose,
    selectCharacter,
    selectPose,
  } = useIkEditor();

  useEffect(() => {
    const hasExpr = (presets.EXPRESSION?.length ?? 0) > 0;
    const hasPrimary = (presets.PRIMARY?.length ?? 0) > 0;
    if (!hasExpr && hasPrimary) {
      setActiveTab('primary');
    }
  }, [presets.EXPRESSION?.length, presets.PRIMARY?.length, selectedCharacter?.id]);

  const sections = [
    { kind: 'primary', title: 'Action', options: presets.PRIMARY || [] },
    { kind: 'expression', title: 'Facial', options: presets.EXPRESSION || [] },
    { kind: 'hands', title: 'Hands', options: presets.HAND || [] },
    { kind: 'legs', title: 'Legs', options: presets.LEGS || [] },
  ];

  const tabs = [
    { kind: 'primary', label: 'Action' },
    { kind: 'expression', label: 'Facial' },
    { kind: 'hands', label: 'Hands' },
    { kind: 'legs', label: 'Legs' },
  ];

  const query = search.trim().toLowerCase();
  const visibleSections = query
    ? sections
        .map((sec) => ({
          ...sec,
          options: sec.options.filter((item) =>
            `${item.title} ${item.animation}`
              .replace(/_/g, ' ')
              .toLowerCase()
              .includes(query)
          ),
        }))
        .filter((sec) => sec.options.length > 0)
    : sections.filter((sec) => sec.kind === activeTab);

  const charQuery = charSearch.trim().toLowerCase();
  const visibleCharacters = charQuery
    ? characters.filter((c) => (c.name || '').toLowerCase().includes(charQuery))
    : characters;

  return (
    <>
      <nav className="ik-animation-desktop-tools" aria-label="IK editor tools">
        <button
          type="button"
          className={activePanel === 'actions' ? 'is-active' : ''}
          aria-pressed={activePanel === 'actions'}
          onClick={() => onPanelChange('actions')}
        >
          <RunningFigureIcon size={18} />
          <span>Actions</span>
        </button>

        <button
          type="button"
          className={activePanel === 'characters' ? 'is-active' : ''}
          aria-pressed={activePanel === 'characters'}
          onClick={() => onPanelChange('characters')}
        >
          <Users size={18} />
          <span>Characters</span>
        </button>
      </nav>

      {activePanel === 'actions' && (
        <aside className="ik-animation-desktop-sidebar" aria-label="Actions sidebar">
          <header>
            <strong>Actions</strong>
            <button
              type="button"
              aria-label="Close Actions sidebar"
              onClick={() => onPanelChange('actions')}
            >
              ×
            </button>
          </header>
          <div className="ik-animation-desktop-sidebar__content">
            <div className="ik-animation-actions">
              <div className="ik-animation-actions__toolbar">
                <label className="ik-animation-actions__search">
                  <Search size={13} />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search all actions"
                    aria-label="Search all actions"
                  />
                </label>

                <div
                  className="ik-animation-actions__tabs"
                  role="tablist"
                  aria-label="Action categories"
                >
                  {tabs.map((tab) => (
                    <button
                      key={tab.kind}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === tab.kind}
                      className={activeTab === tab.kind ? 'is-active' : ''}
                      onClick={() => {
                        setSearch('');
                        setActiveTab(tab.kind);
                      }}
                    >
                      <span>{tab.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {visibleSections.map((sec) => (
                <section key={sec.kind}>
                  <h3>{sec.title}</h3>
                  <div className="ik-animation-actions__grid">
                    {sec.options.map((item) => {
                      const animName =
                        item.animation || item.title?.replace(/\s+/g, '_');
                      const isSelected = selectedActions[sec.kind] === animName;
                      return (
                        <button
                          key={animName}
                          type="button"
                          className={isSelected ? 'is-selected' : ''}
                          onClick={() => onSelectAction(sec.kind, animName)}
                        >
                          <img src={item.thumbnail_url} alt="" loading="lazy" />
                          <span>{item.title.replace(/_/g, ' ')}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}

              {!visibleSections.some((s) => s.options.length > 0) && (
                <div className="ik-animation-actions__empty">No actions found</div>
              )}
            </div>
          </div>
        </aside>
      )}

      {activePanel === 'characters' && (
        <aside className="ik-animation-desktop-sidebar" aria-label="Characters sidebar">
          <header>
            <strong>Characters ({visibleCharacters.length})</strong>
            <button
              type="button"
              aria-label="Close Characters sidebar"
              onClick={() => onPanelChange('characters')}
            >
              ×
            </button>
          </header>
          <div className="ik-animation-desktop-sidebar__content">
            <div className="ik-animation-actions">
              <div className="ik-animation-actions__toolbar">
                <label className="ik-animation-actions__search">
                  <Search size={13} />
                  <input
                    type="search"
                    value={charSearch}
                    onChange={(e) => setCharSearch(e.target.value)}
                    placeholder="Search all characters"
                    aria-label="Search all characters"
                  />
                </label>

                {selectedCharacter?.poses?.length > 1 && (
                  <div
                    className="ik-animation-actions__tabs"
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 4,
                      marginTop: 4,
                    }}
                  >
                    {selectedCharacter.poses.map((p) => (
                      <button
                        key={`${p.structure_id}_${p.pose}`}
                        type="button"
                        className={selectedPose?.pose === p.pose ? 'is-active' : ''}
                        style={{ flex: '1 1 auto', padding: '0 8px' }}
                        onClick={() => selectPose(p)}
                      >
                        <span>{p.pose}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="ik-animation-actions__grid">
                {visibleCharacters.map((charItem) => {
                  const isSelected = selectedCharacter?.id === charItem.id;
                  const thumbSrc = toProxyUrl(
                    charItem.thumbnail_url || charItem.poses?.[0]?.atlas_png
                  );
                  return (
                    <button
                      key={charItem.id}
                      type="button"
                      className={isSelected ? 'is-selected' : ''}
                      onClick={() => selectCharacter(charItem)}
                    >
                      <img src={thumbSrc} alt="" loading="lazy" />
                      <span>{charItem.name}</span>
                    </button>
                  );
                })}
              </div>

              {visibleCharacters.length === 0 && (
                <div className="ik-animation-actions__empty">No characters found</div>
              )}
            </div>
          </div>
        </aside>
      )}
    </>
  );
};
