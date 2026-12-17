import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Pause,
  Play,
  Trash2,
} from 'lucide-react';
import { useIkEditor } from '../context/IkEditorContext';
import {
  applyTimelineAtTime,
  captureIkPose,
  interpolateIkPose,
} from '../utils/spineIkHelpers';

export const PlaybackControls = () => {
  const {
    animationsStackRef,
    editorRef,
    isPlaying,
    setIsPlaying,
    pointerPosition,
    setPointerPosition,
    keyFrames,
    setKeyFrames,
    selectedKeyFrame,
    setSelectedKeyFrame,
    loadState,
    duration,
    controlClips,
    setControlClips,
    selectedControlClipId,
    setSelectedControlClipId,
    recordClips,
    setRecordClips,
    selectedRecordClipId,
    setSelectedRecordClipId,
    isRecording,
  } = useIkEditor();

  const [copiedPose, setCopiedPose] = useState(null);

  useEffect(() => {
    const spine = editorRef.current?.layers?.[0]?.character?.spine;
    if (!spine) return;
    const t = pointerPosition ?? 0;
    const pose = interpolateIkPose(animationsStackRef.current, t);
    applyTimelineAtTime(spine, controlClips, t, pose);
  }, [animationsStackRef, controlClips, editorRef, keyFrames, loadState, pointerPosition]);

  const sortedFrames = [...keyFrames].sort((a, b) => a - b);
  const currentTime = pointerPosition ?? 0;
  const prevFrame = sortedFrames.filter((t) => t < currentTime).at(-1);
  const nextFrame = sortedFrames.find((t) => t > currentTime);

  const canPrev = !isRecording && prevFrame !== undefined;
  const canNext = !isRecording && nextFrame !== undefined;
  const playDisabled =
    loadState === 'LOADING' ||
    isRecording ||
    (keyFrames.length === 0 && controlClips.length === 0);

  const deleteDisabled =
    loadState === 'LOADING' ||
    isRecording ||
    (selectedKeyFrame === null &&
      selectedControlClipId === null &&
      selectedRecordClipId === null);

  const copyDisabled = copiedPose
    ? loadState === 'LOADING' || isRecording
    : loadState === 'LOADING' || isRecording || selectedKeyFrame === null;

  const seekToFrame = (t) => {
    if (isRecording || t === undefined) return;
    setIsPlaying(false);
    setPointerPosition(t);
    setSelectedKeyFrame(t);
  };

  const togglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (keyFrames.length === 0 && controlClips.length === 0) return;
    setIsPlaying(true);
  };

  const addFrame = () => {
    const t = Number((pointerPosition ?? 0).toFixed(3));
    const skeleton = editorRef.current?.layers?.[0]?.character?.spine?.skeleton;
    if (!skeleton) return;
    animationsStackRef.current[t] = captureIkPose(skeleton);
    setKeyFrames((prev) =>
      prev.includes(t) ? prev : [...prev, t].sort((a, b) => a - b)
    );
    setSelectedKeyFrame(t);
  };

  const copySelectedKeyframe = () => {
    if (selectedKeyFrame === null) return;
    const pose = animationsStackRef.current[selectedKeyFrame];
    if (!pose) return;
    setCopiedPose(
      Object.fromEntries(
        Object.entries(pose).map(([k, v]) => [k, { ...v }])
      )
    );
  };

  const pasteCopiedKeyframe = () => {
    if (!copiedPose) return;
    const t = Number((pointerPosition ?? 0).toFixed(3));
    animationsStackRef.current[t] = Object.fromEntries(
      Object.entries(copiedPose).map(([k, v]) => [k, { ...v }])
    );
    setKeyFrames((prev) =>
      prev.includes(t) ? prev : [...prev, t].sort((a, b) => a - b)
    );
    setSelectedKeyFrame(t);
    setSelectedControlClipId(null);
    setSelectedRecordClipId(null);
    setCopiedPose(null);
  };

  const deleteSelected = () => {
    if (selectedRecordClipId !== null) {
      setRecordClips((prev) => prev.filter((c) => c.id !== selectedRecordClipId));
      setSelectedRecordClipId(null);
      return;
    }
    if (selectedControlClipId !== null) {
      setControlClips((prev) => prev.filter((c) => c.id !== selectedControlClipId));
      setSelectedControlClipId(null);
      return;
    }
    if (selectedKeyFrame !== null) {
      delete animationsStackRef.current[selectedKeyFrame];
      setKeyFrames((prev) => prev.filter((t) => t !== selectedKeyFrame));
      setSelectedKeyFrame(null);
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'row',
        position: 'absolute',
        left: '50%',
        bottom: '210px',
        transform: 'translateX(-50%)',
        justifyContent: 'center',
        zIndex: 110,
      }}
    >
      <div
        className="ik-animation-desktop-player"
        aria-label="Animation playback controls"
      >
        <label className="ik-animation-desktop-player__time">
          <input
            id="ik-timeline-position"
            name="timelinePosition"
            type="number"
            min="0"
            max={duration}
            step="0.1"
            aria-label="Current timeline position in seconds"
            value={Number((pointerPosition ?? 0).toFixed(2))}
            onChange={(e) => {
              const val = parseFloat(e.target.value);
              if (Number.isNaN(val) || val < 0) setPointerPosition(0);
              else if (val > duration) setPointerPosition(duration);
              else setPointerPosition(val);
            }}
          />
          <span>s</span>
        </label>

        <div className="ik-animation-desktop-player__divider" />

        <button
          type="button"
          className="is-icon"
          aria-label="Previous keyframe"
          disabled={!canPrev}
          onClick={() => seekToFrame(prevFrame)}
        >
          <ChevronLeft size={17} />
        </button>

        <button
          type="button"
          className="is-play"
          aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
          disabled={playDisabled}
          onClick={togglePlay}
        >
          {isPlaying ? <Pause size={18} /> : <Play size={18} />}
        </button>

        <button
          type="button"
          className="is-icon"
          aria-label="Next keyframe"
          disabled={!canNext}
          onClick={() => seekToFrame(nextFrame)}
        >
          <ChevronRight size={17} />
        </button>

        <button
          type="button"
          className="is-add-frame"
          disabled={loadState === 'LOADING' || isRecording}
          onClick={addFrame}
        >
          Add Frame
        </button>

        <button
          type="button"
          className="is-keyframe-action"
          aria-label={
            copiedPose
              ? 'Paste keyframe at current position'
              : 'Copy selected keyframe'
          }
          title={copiedPose ? 'Paste keyframe' : 'Copy keyframe'}
          disabled={copyDisabled}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={copiedPose ? pasteCopiedKeyframe : copySelectedKeyframe}
        >
          {copiedPose ? <ClipboardPaste size={17} /> : <Copy size={17} />}
        </button>

        <button
          type="button"
          className="is-delete"
          aria-label="Select a timeline item to delete"
          disabled={deleteDisabled}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={deleteSelected}
        >
          <Trash2 size={17} />
        </button>
      </div>
    </div>
  );
};
