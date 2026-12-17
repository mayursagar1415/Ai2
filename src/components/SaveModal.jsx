import React from 'react';
import { Download, X } from 'lucide-react';
import { useIkEditor } from '../context/IkEditorContext';

export const SaveModal = () => {
  const {
    isSaveModalOpen,
    setIsSaveModalOpen,
    title,
    setTitle,
    animationsStackRef,
    controlClips,
    keyFrames,
    duration,
  } = useIkEditor();

  if (!isSaveModalOpen) return null;

  const handleExport = () => {
    const payload = {
      title: title || 'Custom Animation',
      duration,
      keyFrames,
      ikPoses: animationsStackRef.current,
      controlClips,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(title || 'custom-animation').replace(/\s+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setIsSaveModalOpen(false);
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 999,
        backgroundColor: 'rgba(0,0,0,0.65)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      onClick={() => setIsSaveModalOpen(false)}
    >
      <div
        style={{
          width: 380,
          backgroundColor: '#151719',
          border: '1px solid #2b2f34',
          borderRadius: 12,
          padding: 20,
          color: '#f4f5f6',
          boxShadow: '0 20px 50px rgba(0,0,0,0.55)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 14,
          }}
        >
          <strong style={{ fontSize: 15 }}>Save Custom Animation</strong>
          <button
            type="button"
            onClick={() => setIsSaveModalOpen(false)}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#8f969f',
              cursor: 'pointer',
              padding: 4,
            }}
          >
            <X size={16} />
          </button>
        </div>

        <label style={{ display: 'block', fontSize: 12, color: '#8f969f', marginBottom: 6 }}>
          Animation Name
        </label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          style={{
            width: '100%',
            height: 36,
            padding: '0 10px',
            borderRadius: 8,
            border: '1px solid #30343a',
            backgroundColor: '#1c1f22',
            color: '#f4f5f6',
            fontSize: 13,
            outline: 'none',
            marginBottom: 14,
          }}
        />

        <div style={{ fontSize: 11, color: '#8f969f', marginBottom: 16 }}>
          Keyframes: <strong style={{ color: '#f4f5f6' }}>{keyFrames.length}</strong> ·
          Action clips: <strong style={{ color: '#f4f5f6' }}>{controlClips.length}</strong>
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={() => setIsSaveModalOpen(false)}
            style={{
              height: 34,
              padding: '0 14px',
              borderRadius: 8,
              border: '1px solid #30343a',
              backgroundColor: '#1c1f22',
              color: '#c5cad0',
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleExport}
            style={{
              height: 34,
              padding: '0 14px',
              borderRadius: 8,
              border: '1px solid #4285f4',
              backgroundColor: '#4285f4',
              color: '#ffffff',
              fontSize: 12,
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              cursor: 'pointer',
            }}
          >
            <Download size={14} />
            Export JSON
          </button>
        </div>
      </div>
    </div>
  );
};
