import React, { useEffect, useRef } from 'react';
import {
  Copy,
  Eye,
  EyeOff,
  Lock,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Scissors,
  SkipBack,
  SkipForward,
  Trash2,
  Unlock,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';

const formatTime = (s) => {
  const sec = Math.max(0, Number(s) || 0);
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
};

export const StudioTimeline = () => {
  const {
    scenes,
    currentScene,
    currentSceneId,
    setCurrentSceneId,
    addScene,
    updateCurrentScene,
    selectedLayer,
    selectedLayerId,
    setSelectedLayerId,
    updateLayer,
    deleteLayer,
    duplicateLayer,
    splitLayerAtTime,
    time,
    setTime,
    isPlaying,
    setIsPlaying,
    playbackSpeed,
    setPlaybackSpeed,
    stageZoom,
    setStageZoom,
  } = useStudio();

  const trackAreaRef = useRef(null);
  const audioElsRef = useRef(new Map());
  const clipDragRef = useRef(null);

  const duration = currentScene?.duration || 10;
  const layers = currentScene?.layers || [];

  // Sync HTML5 audio layers during playback
  useEffect(() => {
    const audioLayers = layers.filter((l) => l.type === 'AUDIO');
    const activeIds = new Set(audioLayers.map((a) => a.id));

    for (const [id, el] of audioElsRef.current.entries()) {
      if (!activeIds.has(id)) {
        el.pause();
        el.src = '';
        audioElsRef.current.delete(id);
      }
    }

    audioLayers.forEach((au) => {
      const proxied = au.url?.startsWith('http') ? `/cdn-proxy/${au.url}` : au.url;
      let el = audioElsRef.current.get(au.id);
      if (!el) {
        el = new Audio(proxied);
        audioElsRef.current.set(au.id, el);
      }
      el.volume = au.muted ? 0 : au.volume ?? 0.85;
      const start = au.startTime ?? 0;
      const end = start + (au.duration ?? 10);
      const shouldPlay = isPlaying && time >= start && time <= end;

      if (shouldPlay) {
        const targetOffset = time - start;
        if (Math.abs(el.currentTime - targetOffset) > 0.35) {
          el.currentTime = targetOffset;
        }
        if (el.paused) el.play().catch(() => {});
      } else if (!el.paused) {
        el.pause();
      }
    });
  }, [isPlaying, layers, time]);

  const handleScrub = (e) => {
    if (clipDragRef.current) return;
    const rect = trackAreaRef.current?.getBoundingClientRect();
    if (!rect) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    setIsPlaying(false);
    setTime(Number((ratio * duration).toFixed(2)));
  };

  const startTrimDrag = (e, layer, edge) => {
    e.stopPropagation();
    const rect = trackAreaRef.current?.getBoundingClientRect();
    if (!rect) return;
    clipDragRef.current = {
      layerId: layer.id,
      edge,
      startX: e.clientX,
      trackWidth: rect.width,
      origStart: layer.startTime ?? 0,
      origDur: layer.duration ?? duration,
    };

    const onMove = (ev) => {
      const d = clipDragRef.current;
      if (!d) return;
      const dt = ((ev.clientX - d.startX) / d.trackWidth) * duration;
      if (d.edge === 'left') {
        const nextStart = Math.max(0, Math.min(d.origStart + d.origDur - 0.5, d.origStart + dt));
        const nextDur = d.origDur - (nextStart - d.origStart);
        updateLayer(d.layerId, {
          startTime: Number(nextStart.toFixed(2)),
          duration: Number(nextDur.toFixed(2)),
        });
      } else if (d.edge === 'right') {
        const nextDur = Math.max(0.5, Math.min(duration - d.origStart, d.origDur + dt));
        updateLayer(d.layerId, { duration: Number(nextDur.toFixed(2)) });
      }
    };

    const onUp = () => {
      clipDragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const ticks = Array.from({ length: Math.min(60, Math.ceil(duration) + 1) }, (_, i) => i);

  return (
    <section className="studio-timeline">
      {/* Action Bar */}
      <div className="studio-tl-toolbar">
        <div className="studio-tl-actions">
          <button
            type="button"
            className="studio-tl-action-btn"
            disabled={!selectedLayer}
            onClick={() => selectedLayer && duplicateLayer(selectedLayer.id)}
          >
            <Copy size={13} />
            <span>Duplicate</span>
          </button>
          <button
            type="button"
            className="studio-tl-action-btn"
            disabled={!selectedLayer}
            onClick={() => selectedLayer && splitLayerAtTime(selectedLayer.id, time)}
          >
            <Scissors size={13} />
            <span>Split</span>
          </button>
        </div>

        <div className="studio-tl-controls">
          <button
            type="button"
            className="studio-icon-btn"
            onClick={() => {
              setIsPlaying(false);
              setTime(0);
            }}
            title="Skip to Start"
          >
            <SkipBack size={14} />
          </button>
          <button
            type="button"
            className="studio-icon-btn"
            onClick={() => setTime((t) => Math.max(0, t - 5))}
            title="Back 5s"
          >
            <RotateCcw size={14} />
          </button>
          <button
            type="button"
            className="studio-tl-play-round"
            onClick={() => setIsPlaying((p) => !p)}
            title={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause size={15} /> : <Play size={15} />}
          </button>
          <button
            type="button"
            className="studio-icon-btn"
            onClick={() => setTime((t) => Math.min(duration, t + 5))}
            title="Forward 5s"
          >
            <RotateCw size={14} />
          </button>
          <button
            type="button"
            className="studio-icon-btn"
            onClick={() => {
              setIsPlaying(false);
              setTime(duration);
            }}
            title="Skip to End"
          >
            <SkipForward size={14} />
          </button>

          <span className="studio-tl-timecode">{formatTime(time)}</span>

          <button
            type="button"
            className="studio-tl-speed-btn"
            onClick={() =>
              setPlaybackSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : s === 2 ? 0.5 : 1))
            }
            title="Playback Speed"
          >
            {playbackSpeed}x
          </button>
        </div>

        <div className="studio-tl-right-tools">
          <button
            type="button"
            className="studio-icon-btn"
            onClick={() => setStageZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2))))}
            title="Zoom Out Stage"
          >
            <ZoomOut size={14} />
          </button>
          <button
            type="button"
            className="studio-icon-btn"
            onClick={() => setStageZoom((z) => Math.min(1.8, Number((z + 0.1).toFixed(2))))}
            title="Zoom In Stage"
          >
            <ZoomIn size={14} />
          </button>
          <span className="studio-tl-dur-label">Dur:</span>
          <input
            type="number"
            className="studio-tl-dur-input"
            min={3}
            max={120}
            value={duration}
            onChange={(e) =>
              updateCurrentScene({
                duration: Math.min(120, Math.max(3, Number(e.target.value) || 10)),
              })
            }
          />
        </div>
      </div>

      {/* Scene Tabs Bar */}
      <div className="studio-scene-bar">
        {scenes.map((sc, idx) => (
          <button
            key={sc.id}
            type="button"
            className={`studio-scene-tab ${sc.id === currentSceneId ? 'active' : ''}`}
            onClick={() => {
              setCurrentSceneId(sc.id);
              setTime(0);
              setIsPlaying(false);
            }}
          >
            {sc.name || `Scene ${idx + 1}`}
          </button>
        ))}
        <button type="button" className="studio-scene-new" onClick={addScene}>
          <Plus size={13} />
          <span>New Scene</span>
        </button>
      </div>

      {/* Multi-Track Body */}
      <div className="studio-tl-body">
        <div className="studio-tl-labels">
          <div className="studio-tl-version">v85.11.10</div>
          {layers.map((l) => (
            <div
              key={l.id}
              className={`studio-tl-label-row ${l.id === selectedLayerId ? 'active' : ''}`}
              onClick={() => setSelectedLayerId(l.id)}
            >
              <span className="studio-tl-name">{l.name}</span>
              <button
                type="button"
                className="studio-icon-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  updateLayer(l.id, { visible: l.visible === false });
                }}
              >
                {l.visible === false ? <EyeOff size={12} /> : <Eye size={12} />}
              </button>
              <button
                type="button"
                className="studio-icon-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  updateLayer(l.id, { locked: !l.locked });
                }}
              >
                {l.locked ? <Lock size={12} /> : <Unlock size={12} />}
              </button>
              <button
                type="button"
                className="studio-icon-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteLayer(l.id);
                }}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>

        <div ref={trackAreaRef} className="studio-tl-tracks" onClick={handleScrub}>
          <div className="studio-tl-ruler">
            {ticks.map((sec) => (
              <span
                key={sec}
                className="studio-tl-tick"
                style={{ left: `${(sec / duration) * 100}%` }}
              >
                {sec}
              </span>
            ))}
          </div>

          <div
            className="studio-tl-playhead"
            style={{ left: `${Math.min(100, (time / duration) * 100)}%` }}
          />

          {layers.map((l) => {
            const start = l.startTime ?? 0;
            const dur = l.duration ?? duration;
            const leftPct = Math.min(100, (start / duration) * 100);
            const widthPct = Math.min(100 - leftPct, Math.max(4, (dur / duration) * 100));
            const clipName =
              l.type === 'SPINE'
                ? l.timeline?.animations?.[0]?.name || 'Idle'
                : l.name;
            return (
              <div
                key={l.id}
                className={`studio-tl-track-row ${l.id === selectedLayerId ? 'active' : ''}`}
              >
                <div
                  className={`studio-tl-clip type-${l.type.toLowerCase()} ${
                    l.id === selectedLayerId ? 'selected' : ''
                  }`}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedLayerId(l.id);
                  }}
                >
                  <span
                    className="studio-tl-trim left"
                    onPointerDown={(e) => startTrimDrag(e, l, 'left')}
                  >
                    ‹
                  </span>
                  <span className="studio-tl-clip-text">{clipName}</span>
                  <span
                    className="studio-tl-trim right"
                    onPointerDown={(e) => startTrimDrag(e, l, 'right')}
                  >
                    ›
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
