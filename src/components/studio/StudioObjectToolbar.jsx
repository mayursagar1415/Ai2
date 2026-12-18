import React from 'react';
import {
  ArrowUpDown,
  CircleDot,
  FlipHorizontal,
  Gauge,
  Glasses,
  Palette,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';

export const StudioObjectToolbar = () => {
  const {
    selectedLayer,
    updateLayer,
    deleteLayer,
    moveLayerOrder,
    openIkEditorForLayer,
    rightPanel,
    setRightPanel,
    showToast,
  } = useStudio();

  if (!selectedLayer) return null;

  const isChar = selectedLayer.type === 'SPINE';
  const isAudio = selectedLayer.type === 'AUDIO';

  const togglePanel = (id) => {
    setRightPanel((prev) => (prev === id ? null : id));
  };

  return (
    <div className="studio-floating-toolbar-wrap">
      <div className="studio-object-toolbar">
        {!isAudio && (
          <button
            type="button"
            className="studio-obj-btn"
            onClick={() => updateLayer(selectedLayer.id, { flipX: !selectedLayer.flipX })}
            title="Flip Horizontal"
          >
            <FlipHorizontal size={14} />
            <span>Flip</span>
          </button>
        )}

        {!isAudio && (
          <button
            type="button"
            className={`studio-obj-btn ${selectedLayer.pathEnabled ? 'active-pill' : ''}`}
            onClick={() => {
              const next = !selectedLayer.pathEnabled;
              updateLayer(selectedLayer.id, { pathEnabled: next });
              showToast(
                next
                  ? 'Path (A-to-B) enabled: drag the semi-transparent end pose!'
                  : 'Path (A-to-B) disabled'
              );
            }}
            title="Toggle A-to-B Motion Path"
          >
            <CircleDot size={14} />
            <span>Path</span>
          </button>
        )}

        {isChar && (
          <button
            type="button"
            className={`studio-obj-btn ${rightPanel === 'speed' ? 'active-pill' : ''}`}
            onClick={() => togglePanel('speed')}
            title="Animation Speed"
          >
            <Gauge size={14} />
            <span>Speed</span>
          </button>
        )}

        {isChar && (
          <button
            type="button"
            className="studio-obj-btn accent"
            onClick={() => openIkEditorForLayer(selectedLayer)}
            title="Open Custom Animation IK Editor"
          >
            <Sparkles size={14} />
            <span>Anim IK</span>
          </button>
        )}

        {!isAudio && (
          <button
            type="button"
            className={`studio-obj-btn ${rightPanel === 'adjust' ? 'active-pill' : ''}`}
            onClick={() => togglePanel('adjust')}
            title="Adjust Color & Opacity"
          >
            <Palette size={14} />
            <span>Adjust</span>
          </button>
        )}

        {isChar && (
          <button
            type="button"
            className={`studio-obj-btn ${rightPanel === 'props' ? 'active-pill' : ''}`}
            onClick={() => togglePanel('props')}
            title="Props & Accessories"
          >
            <Glasses size={14} />
            <span>Props</span>
          </button>
        )}

        {!isAudio && (
          <button
            type="button"
            className="studio-obj-btn"
            onClick={() => moveLayerOrder(selectedLayer.id, 'up')}
            title="Bring Forward"
          >
            <ArrowUpDown size={14} />
            <span>Sort</span>
          </button>
        )}

        <button
          type="button"
          className="studio-obj-btn danger"
          onClick={() => deleteLayer(selectedLayer.id)}
          title="Delete Layer"
        >
          <Trash2 size={14} />
          <span>Delete</span>
        </button>
      </div>
    </div>
  );
};
