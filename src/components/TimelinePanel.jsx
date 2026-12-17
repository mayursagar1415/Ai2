import React, { useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useIkEditor } from '../context/IkEditorContext';
import {
  CLIP_ROW_HEIGHT,
  DEFAULT_PIXELS_PER_SECOND,
  DURATION_BAR_HEIGHT,
  IK_POSE_ROW_HEIGHT,
  MAX_PIXELS_PER_SECOND,
  MIN_PIXELS_PER_SECOND,
  TIMELINE_HEIGHT,
  TRACK_DEFINITIONS,
  TRACK_LABEL_WIDTH,
} from '../utils/spineIkHelpers';

const TimeRuler = () => {
  const { pixelsPerSecond, duration } = useIkEditor();
  const ticks = Array.from({ length: duration * 2 + 1 }, (_, i) => i / 2);

  return (
    <div
      style={{
        width: `max(calc(100% - ${TRACK_LABEL_WIDTH}px), ${duration * pixelsPerSecond}px)`,
        minWidth: 0,
        flex: '0 0 auto',
        position: 'relative',
        height: `${DURATION_BAR_HEIGHT}px`,
        overflow: 'visible',
      }}
    >
      {ticks.map((t) => (
        <div
          key={t}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            position: 'absolute',
            left: t * pixelsPerSecond,
            top: 0,
          }}
        >
          <div
            style={{
              width: '1px',
              backgroundColor: 'rgb(97, 97, 97)',
              height: t % 1 === 0 ? '16px' : '8px',
              marginBottom: '4px',
            }}
          />
          {t % 1 === 0 && (
            <div
              style={{
                position: 'absolute',
                left: '10px',
                top: '-10px',
              }}
            >
              <span
                style={{
                  display: 'inline-block',
                  marginTop: '10px',
                  fontSize: '10px',
                  color: '#8f969f',
                  userSelect: 'none',
                  pointerEvents: 'none',
                }}
              >
                {Math.floor(t)}
              </span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

const KeyframeDiamond = ({
  time,
  pixelsPerSecond,
  duration,
  isSelected,
  updateKeyFrameTime,
  setSelectedKeyFrame,
  containerRef,
  top,
}) => {
  const {
    setIsPlaying,
    setPointerPosition,
    setSelectedControlClipId,
    setSelectedRecordClipId,
  } = useIkEditor();

  const [dragging, setDragging] = useState(false);
  const [localTime, setLocalTime] = useState(time);
  const ref = useRef(null);

  useEffect(() => {
    if (!dragging) setLocalTime(time);
  }, [time, dragging]);

  const selectThis = (t) => {
    setIsPlaying(false);
    setPointerPosition(t);
    setSelectedControlClipId(null);
    setSelectedRecordClipId(null);
    setSelectedKeyFrame(t);
  };

  const onPointerDown = (e) => {
    e.stopPropagation();
    setDragging(true);
    selectThis(time);
    ref.current?.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e) => {
    if (!dragging || !containerRef.current) return;
    e.preventDefault();
    const el = containerRef.current;
    const rect = el.getBoundingClientRect();
    const raw = (e.clientX + el.scrollLeft - rect.left - TRACK_LABEL_WIDTH) / pixelsPerSecond;
    setLocalTime(Number(Math.min(Math.max(raw, 0), duration).toFixed(3)));
  };

  const onPointerUp = (e) => {
    if (!dragging) return;
    setDragging(false);
    ref.current?.releasePointerCapture(e.pointerId);
    updateKeyFrameTime(time, localTime);
    selectThis(localTime);
  };

  return (
    <div
      ref={ref}
      data-timeline-interactive="true"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      style={{
        position: 'absolute',
        left: TRACK_LABEL_WIDTH + localTime * pixelsPerSecond,
        top,
        height: '16px',
        width: '16px',
        backgroundColor: '#FFFFFF',
        cursor: 'pointer',
        pointerEvents: 'all',
        zIndex: 10,
        border: isSelected ? '2px solid #4285f4' : '1px solid #141517',
        borderRadius: '3px',
        boxShadow: isSelected ? '0 0 0 3px rgba(66, 133, 244, 0.3)' : 'none',
        transform: 'translate(-50%, -50%) rotate(45deg)',
        touchAction: 'none',
      }}
    />
  );
};

const ActionClipBar = ({ clip, color, pixelsPerSecond, duration, trackHeight }) => {
  const {
    editorRef,
    setControlClips,
    selectedControlClipId,
    setSelectedControlClipId,
    setSelectedRecordClipId,
    setSelectedKeyFrame,
    setDuration,
  } = useIkEditor();

  const isSelected = selectedControlClipId === clip.id;
  const spine = editorRef.current?.layers?.[0]?.character?.spine;
  const animDuration =
    spine?.skeleton?.data?.animations?.find((a) => a.name === clip.animationName)
      ?.duration ?? clip.duration;
  const loops = animDuration > 0 ? clip.duration / animDuration : 1;

  const startDrag = (e, mode) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedKeyFrame(null);
    setSelectedRecordClipId(null);
    setSelectedControlClipId(clip.id);

    const startX = e.clientX;
    const origStart = clip.startTime;
    const origDur = clip.duration;
    const origEnd = origStart + origDur;

    const onMove = (mv) => {
      const dt = (mv.clientX - startX) / pixelsPerSecond;
      setControlClips((prev) =>
        prev.map((c) => {
          if (c.id !== clip.id) return c;
          if (mode === 'move') {
            const nextStart = Math.min(Math.max(origStart + dt, 0), Math.max(0, duration - origDur));
            return { ...c, startTime: Number(nextStart.toFixed(2)) };
          }
          if (mode === 'resize-left') {
            const nextStart = Math.min(Math.max(origStart + dt, 0), origEnd - 0.25);
            return {
              ...c,
              startTime: Number(nextStart.toFixed(2)),
              duration: Number((origEnd - nextStart).toFixed(2)),
            };
          }
          const nextDur = Math.max(origDur + dt, 0.25);
          const nextEnd = origStart + nextDur;
          if (nextEnd > duration) {
            setDuration(Math.ceil(nextEnd * 2) / 2);
          }
          return { ...c, duration: Number(nextDur.toFixed(2)) };
        })
      );
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
  };

  return (
    <div
      data-timeline-interactive="true"
      onPointerDown={(e) => startDrag(e, 'move')}
      aria-selected={isSelected}
      title={`${clip.animationName.replace(/_/g, ' ')} · ${clip.duration.toFixed(2)}s · loops ${loops.toFixed(1)}×`}
      style={{
        position: 'absolute',
        left: TRACK_LABEL_WIDTH + clip.startTime * pixelsPerSecond,
        top: 5,
        width: Math.max(clip.duration * pixelsPerSecond, 28),
        height: trackHeight - 10,
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        padding: '0 24px',
        border: `1px solid ${isSelected ? '#FFFFFF' : color}`,
        background: `repeating-linear-gradient(135deg, ${color}D9 0, ${color}D9 12px, ${color}B8 12px, ${color}B8 24px)`,
        boxShadow: isSelected ? `0 0 0 2px ${color}59` : 'none',
        opacity: isSelected ? 1 : 0.72,
        color: '#FFFFFF',
        cursor: 'grab',
        overflow: 'hidden',
        touchAction: 'none',
        zIndex: isSelected ? 5 : 3,
      }}
    >
      <div
        onPointerDown={(e) => startDrag(e, 'resize-left')}
        aria-label="Resize clip from start"
        style={{
          position: 'absolute',
          inset: '0 auto 0 0',
          width: 18,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'ew-resize',
          backgroundColor: isSelected ? '#FFFFFF' : 'rgba(255,255,255,.5)',
          color: isSelected ? '#151719' : 'rgba(21,23,25,.7)',
          fontSize: 17,
          fontWeight: 700,
        }}
      >
        ‹
      </div>
      <span
        style={{
          fontSize: 10,
          fontWeight: 600,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {clip.animationName.replace(/_/g, ' ')}
      </span>
      {loops > 1.05 && (
        <span style={{ fontSize: 9, opacity: 0.9, whiteSpace: 'nowrap' }}>
          ↻ {loops.toFixed(1)}×
        </span>
      )}
      <div
        onPointerDown={(e) => startDrag(e, 'resize-right')}
        aria-label="Resize clip from end"
        style={{
          position: 'absolute',
          inset: '0 0 0 auto',
          width: 18,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'ew-resize',
          backgroundColor: isSelected ? '#FFFFFF' : 'rgba(255,255,255,.5)',
          color: isSelected ? '#151719' : 'rgba(21,23,25,.7)',
          fontSize: 17,
          fontWeight: 700,
        }}
      >
        ›
      </div>
    </div>
  );
};

const Playhead = ({ containerRef, height }) => {
  const {
    pointerPosition,
    setPointerPosition,
    isPlaying,
    setIsPlaying,
    pixelsPerSecond,
    animationsStackRef,
    duration,
    controlClips,
    recordClips,
  } = useIkEditor();

  const [hovered, setHovered] = useState(false);
  const [dragging, setDragging] = useState(false);
  const headRef = useRef(null);
  const posRef = useRef(pointerPosition ?? 0);

  useEffect(() => {
    posRef.current = pointerPosition ?? 0;
  }, [pointerPosition]);

  // Playback loop
  useEffect(() => {
    if (!isPlaying) return;
    const kfTimes = Object.keys(animationsStackRef.current).map(Number);
    const clipEnds = controlClips.map((c) => c.startTime + c.duration);
    const recEnds = recordClips.map((c) => c.startTime + c.duration);
    const maxTime = Math.max(0, ...kfTimes, ...clipEnds, ...recEnds);

    if (maxTime <= 0) {
      setIsPlaying(false);
      return;
    }

    let current = posRef.current >= maxTime ? 0 : posRef.current;
    if (posRef.current >= maxTime) setPointerPosition(0);

    let lastNow = performance.now();
    let rafId;
    const tick = (now) => {
      const dt = (now - lastNow) / 1000;
      lastNow = now;
      current += dt;
      if (current >= maxTime) current %= maxTime;
      setPointerPosition(current);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [animationsStackRef, controlClips, isPlaying, recordClips, setIsPlaying, setPointerPosition]);

  // Click anywhere in timeline to seek
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let seeking = false;
    const seekFromClientX = (clientX) => {
      const rect = el.getBoundingClientRect();
      const raw = (clientX - rect.left + el.scrollLeft - TRACK_LABEL_WIDTH) / pixelsPerSecond;
      const clamped = Math.min(Math.max(raw, 0), duration);
      setPointerPosition(clamped);
    };

    const onDown = (e) => {
      if (e.button !== 0) return;
      if (e.target?.closest?.("[data-timeline-interactive='true']")) return;
      seeking = true;
      setIsPlaying(false);
      seekFromClientX(e.clientX);
      e.preventDefault();
    };
    const onMove = (e) => {
      if (!seeking) return;
      seekFromClientX(e.clientX);
      e.preventDefault();
    };
    const onUp = () => {
      seeking = false;
    };

    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [containerRef, duration, pixelsPerSecond, setIsPlaying, setPointerPosition]);

  // Dragging playhead knob
  const onKnobDown = (e) => {
    e.stopPropagation();
    e.preventDefault();
    setDragging(true);
    setIsPlaying(false);

    const onMove = (mv) => {
      if (!containerRef.current) return;
      const el = containerRef.current;
      const rect = el.getBoundingClientRect();
      const raw = (mv.clientX - rect.left + el.scrollLeft - TRACK_LABEL_WIDTH) / pixelsPerSecond;
      setPointerPosition(Math.min(Math.max(raw, 0), duration));
    };
    const onUp = () => {
      setDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
  };

  return (
    <div style={{ position: 'absolute', top: 0, left: 0, height }}>
      <div
        style={{
          position: 'absolute',
          left: TRACK_LABEL_WIDTH + (pointerPosition ?? 0) * pixelsPerSecond,
          top: 0,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'start',
          alignItems: 'center',
          height: '100%',
          width: 1,
        }}
      >
        <div
          ref={headRef}
          data-timeline-interactive="true"
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onPointerDown={onKnobDown}
          style={{
            position: 'absolute',
            top: 1,
            left: '50%',
            width: 14,
            height: 14,
            border: '2px solid #FFFFFF',
            borderRadius: '50%',
            backgroundColor: '#FFFFFF',
            boxShadow:
              dragging || hovered
                ? '0 0 0 4px rgba(255,255,255,.2)'
                : '0 1px 4px rgba(0,0,0,.45)',
            cursor: 'ew-resize',
            transform: `translate(-50%, -50%) scale(${dragging || hovered ? 1.12 : 1})`,
            transition: 'transform 140ms ease, box-shadow 140ms ease',
            zIndex: 3,
            touchAction: 'none',
          }}
        />
        <div
          style={{
            height: 'calc(100% - 6px)',
            width: '2px',
            position: 'absolute',
            top: 6,
            left: '50%',
            transform: 'translateX(-50%)',
            backgroundColor: '#FFFFFF',
            boxShadow: '0 0 0 1px rgba(0,0,0,.22)',
            pointerEvents: 'none',
            userSelect: 'none',
            zIndex: 2,
          }}
        />
      </div>
    </div>
  );
};

export const TimelinePanel = () => {
  const {
    keyFrames,
    selectedKeyFrame,
    setSelectedKeyFrame,
    pixelsPerSecond,
    setPixelsPerSecond,
    duration,
    animationsStackRef,
    setKeyFrames,
    controlClips,
    setSelectedControlClipId,
    setSelectedRecordClipId,
  } = useIkEditor();

  const scrollRef = useRef(null);
  const tracksHeight = IK_POSE_ROW_HEIGHT + TRACK_DEFINITIONS.length * CLIP_ROW_HEIGHT;
  const totalHeight = tracksHeight + DURATION_BAR_HEIGHT;
  const zoomPercent = Math.round((pixelsPerSecond / DEFAULT_PIXELS_PER_SECOND) * 100);

  const updateKeyFrameTime = (oldTime, newTime) => {
    const pose = animationsStackRef.current[oldTime];
    if (pose) {
      delete animationsStackRef.current[oldTime];
      animationsStackRef.current[newTime] = pose;
    }
    setKeyFrames((prev) =>
      prev.map((t) => (t === oldTime ? newTime : t)).sort((a, b) => a - b)
    );
  };

  const zoomTimeline = (factor) => {
    setPixelsPerSecond((prev) =>
      Math.min(MAX_PIXELS_PER_SECOND, Math.max(MIN_PIXELS_PER_SECOND, Math.round(prev * factor)))
    );
  };

  return (
    <div
      style={{
        position: 'absolute',
        overflow: 'hidden',
        left: 0,
        right: 0,
        bottom: 0,
        height: `${TIMELINE_HEIGHT}px`,
        boxSizing: 'border-box',
        backgroundColor: '#151719',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'stretch',
      }}
    >
      <div
        ref={scrollRef}
        className="ik-animation-timeline"
        style={{
          display: 'flex',
          height: totalHeight,
          flexDirection: 'column',
          width: '100%',
          overflowX: 'auto',
          overflowY: 'auto',
          borderTop: '1px solid #2b2f34',
          backgroundColor: 'transparent',
          position: 'relative',
          scrollbarWidth: 'none',
        }}
        onPointerDown={() => {
          setSelectedKeyFrame(null);
          setSelectedControlClipId(null);
          setSelectedRecordClipId(null);
        }}
      >
        <div>
          {/* Ruler row */}
          <div
            style={{
              display: 'flex',
              height: DURATION_BAR_HEIGHT,
              gap: 0,
              width: '100%',
              flexShrink: 0,
            }}
          >
            <div
              style={{
                width: TRACK_LABEL_WIDTH,
                minWidth: TRACK_LABEL_WIDTH,
                flex: '0 0 auto',
                position: 'sticky',
                left: 0,
                zIndex: 21,
                boxSizing: 'border-box',
                backgroundColor: '#151719',
                borderRight: '1px solid #2b2f34',
              }}
            />
            <TimeRuler />
          </div>

          {/* Tracks body */}
          <div
            style={{
              width: `max(100%, ${duration * pixelsPerSecond + TRACK_LABEL_WIDTH}px)`,
              position: 'relative',
              height: tracksHeight,
            }}
          >
            {/* Sticky left labels */}
            <div
              style={{
                position: 'sticky',
                left: 0,
                top: 0,
                width: TRACK_LABEL_WIDTH,
                height: '100%',
                zIndex: 20,
                pointerEvents: 'none',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  width: TRACK_LABEL_WIDTH,
                  height: IK_POSE_ROW_HEIGHT,
                  display: 'flex',
                  alignItems: 'center',
                  paddingLeft: 8,
                  borderRight: '1px solid #2b2f34',
                  borderBottom: '1px solid #2b2f34',
                  backgroundColor: '#151719',
                  color: '#8f969f',
                  fontSize: 10,
                }}
              >
                IK Pose
              </div>
              {TRACK_DEFINITIONS.map((trk, idx) => (
                <div
                  key={trk.kind}
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: IK_POSE_ROW_HEIGHT + idx * CLIP_ROW_HEIGHT,
                    width: TRACK_LABEL_WIDTH,
                    height: CLIP_ROW_HEIGHT,
                    display: 'flex',
                    alignItems: 'center',
                    paddingLeft: 8,
                    borderRight: '1px solid #2b2f34',
                    borderBottom: '1px solid #2b2f34',
                    backgroundColor: idx % 2 === 0 ? '#141517' : '#151719',
                    color: '#8f969f',
                    fontSize: 10,
                  }}
                >
                  {trk.label}
                </div>
              ))}
            </div>

            {/* IK Pose Track */}
            <div
              style={{
                position: 'absolute',
                inset: '0 0 auto 0',
                height: IK_POSE_ROW_HEIGHT,
                borderBottom: '1px solid #2b2f34',
                backgroundColor: 'rgba(21, 23, 25, 0.55)',
              }}
            />
            {keyFrames.map((t) => (
              <KeyframeDiamond
                key={t}
                time={t}
                pixelsPerSecond={pixelsPerSecond}
                duration={duration}
                isSelected={selectedKeyFrame === t}
                updateKeyFrameTime={updateKeyFrameTime}
                setSelectedKeyFrame={setSelectedKeyFrame}
                containerRef={scrollRef}
                top={IK_POSE_ROW_HEIGHT / 2}
              />
            ))}

            {/* Expression / Hands / Legs Tracks */}
            {TRACK_DEFINITIONS.map((trk, idx) => (
              <div
                key={trk.kind}
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: IK_POSE_ROW_HEIGHT + idx * CLIP_ROW_HEIGHT,
                  height: CLIP_ROW_HEIGHT,
                  borderBottom: '1px solid #2b2f34',
                  backgroundColor:
                    idx % 2 === 0 ? 'rgba(20, 21, 23, 0.7)' : 'rgba(21, 23, 25, 0.45)',
                }}
              >
                {controlClips
                  .filter((c) => c.kind === trk.kind)
                  .map((c) => (
                    <ActionClipBar
                      key={c.id}
                      clip={c}
                      color={trk.color}
                      pixelsPerSecond={pixelsPerSecond}
                      duration={duration}
                      trackHeight={CLIP_ROW_HEIGHT}
                    />
                  ))}
              </div>
            ))}

            <Playhead height={totalHeight} containerRef={scrollRef} />
          </div>
        </div>
      </div>

      {/* Timeline zoom pill */}
      <div
        className="ik-animation-timeline-zoom"
        data-timeline-interactive="true"
        aria-label="Timeline zoom controls"
      >
        <button
          type="button"
          aria-label="Zoom timeline out"
          title="Zoom out"
          disabled={pixelsPerSecond <= MIN_PIXELS_PER_SECOND}
          onClick={() => zoomTimeline(0.8)}
        >
          <Minus size={14} />
        </button>
        <button
          type="button"
          className="is-level"
          aria-label="Reset timeline zoom"
          onClick={() => setPixelsPerSecond(DEFAULT_PIXELS_PER_SECOND)}
        >
          {zoomPercent}%
        </button>
        <button
          type="button"
          aria-label="Zoom timeline in"
          title="Zoom in"
          disabled={pixelsPerSecond >= MAX_PIXELS_PER_SECOND}
          onClick={() => zoomTimeline(1.25)}
        >
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
};
