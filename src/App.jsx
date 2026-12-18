import React, { useEffect, useMemo, useState } from 'react';
import { Physics } from '@esotericsoftware/spine-pixi-v8';
import { X } from 'lucide-react';
import { IkEditorProvider, useIkEditor } from './context/IkEditorContext';
import { IkCanvasViewport } from './components/IkCanvasViewport';
import { ActionsSidebar } from './components/ActionsSidebar';
import { PlaybackControls } from './components/PlaybackControls';
import { TimelinePanel } from './components/TimelinePanel';
import { StudioProvider, useStudio } from './context/StudioContext';
import { StudioHeader } from './components/studio/StudioHeader';
import { StudioLeftRail } from './components/studio/StudioLeftRail';
import { StudioObjectToolbar } from './components/studio/StudioObjectToolbar';
import { StudioStageCanvas } from './components/studio/StudioStageCanvas';
import { StudioRightInspector } from './components/studio/StudioRightInspector';
import { StudioTimeline } from './components/studio/StudioTimeline';
import { SaveModal } from './components/SaveModal';
import {
  HEADER_HEIGHT,
  TIMELINE_HEIGHT,
  applyTimelineAtTime,
  generateId,
  getIkConstraints,
  getNeckBone,
  interpolateIkPose,
  refreshSpineMesh,
} from './utils/spineIkHelpers';

const ClearAllIcon = ({ size = 15 }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 1024 1024"
    aria-hidden="true"
  >
    <path
      fill="currentColor"
      d="m899.1 869.6l-53-305.6H864c14.4 0 26-11.6 26-26V346c0-14.4-11.6-26-26-26H618V138c0-14.4-11.6-26-26-26H432c-14.4 0-26 11.6-26 26v182H160c-14.4 0-26 11.6-26 26v192c0 14.4 11.6 26 26 26h17.9l-53 305.6c-.3 1.5-.4 3-.4 4.4c0 14.4 11.6 26 26 26h723c1.5 0 3-.1 4.4-.4c14.2-2.4 23.7-15.9 21.2-30M204 390h272V182h72v208h272v104H204zm468 440V674c0-4.4-3.6-8-8-8h-48c-4.4 0-8 3.6-8 8v156H416V674c0-4.4-3.6-8-8-8h-48c-4.4 0-8 3.6-8 8v156H202.8l45.1-260H776l45.1 260z"
    />
  </svg>
);

const IkEditorShell = () => {
  const {
    editorRef,
    selectorRef,
    animationsStackRef,
    keyFrames,
    setKeyFrames,
    setSelectedKeyFrame,
    loadState,
    pointerPosition,
    setPointerPosition,
    setIsPlaying,
    duration,
    controlClips,
    setControlClips,
    setSelectedControlClipId,
    setRecordClips,
    setSelectedRecordClipId,
    isRecording,
    setIsRecording,
    initialValues,
    setIsSaveModalOpen,
    onClose,
  } = useIkEditor();

  const [activePanel, setActivePanel] = useState(null);
  const [isPanning, setIsPanning] = useState(false);
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [toast, setToast] = useState(null);

  const selectedActions = useMemo(() => {
    const t = pointerPosition ?? 0;
    return controlClips.reduce(
      (acc, clip) => {
        if (t >= clip.startTime && t < clip.startTime + clip.duration) {
          acc[clip.kind] = clip.animationName;
        }
        return acc;
      },
      { primary: null, expression: null, hands: null, legs: null }
    );
  }, [controlClips, pointerPosition]);

  // Control locks based on active clips / neck keyframes
  useEffect(() => {
    const selector = selectorRef.current;
    const spine = editorRef.current?.layers?.[0]?.character?.spine;
    if (!selector || !spine) return;
    const ready = loadState === 'SUCCESS';
    const neck = getNeckBone(spine.skeleton);
    const pose = interpolateIkPose(animationsStackRef.current, pointerPosition ?? 0);
    selector.setCustomAnimationControlLocks?.(
      ready && Boolean(selectedActions.hands),
      ready && Boolean(selectedActions.expression),
      ready && (Boolean(selectedActions.expression) || Boolean(neck && pose[neck.data.name]))
    );
  }, [
    animationsStackRef,
    editorRef,
    keyFrames,
    loadState,
    pointerPosition,
    selectedActions.expression,
    selectedActions.hands,
    selectorRef,
  ]);

  // Spacebar to pan
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.code !== 'Space') return;
      if (e.target?.matches?.("input, textarea, select, [contenteditable='true']")) {
        return;
      }
      e.preventDefault();
      setIsSpacePressed(true);
    };
    const onKeyUp = (e) => {
      if (e.code === 'Space') setIsSpacePressed(false);
    };
    const onBlur = () => setIsSpacePressed(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const handleClearAll = () => {
    const char = editorRef.current?.layers?.[0]?.character;
    const skeleton = char?.spine?.skeleton;
    selectorRef.current?.unselect?.();
    setControlClips([]);
    setSelectedControlClipId(null);
    setRecordClips([]);
    setSelectedRecordClipId(null);
    setIsRecording(false);
    if (skeleton) {
      skeleton.setToSetupPose();
      getIkConstraints(skeleton).forEach((c) => {
        const init = initialValues[c.data.name];
        if (init) {
          c.target.x = init.x;
          c.target.y = init.y;
          c.target.rotation = init.angle;
        }
      });
      refreshSpineMesh(char.spine);
    }
    selectorRef.current?.resetCustomAnimationControls?.();
    animationsStackRef.current = {};
    setKeyFrames([]);
    setSelectedKeyFrame(null);
    setPointerPosition(0);
    setIsPlaying(false);
  };

  const handleSelectAction = async (kind, animationName) => {
    const char = editorRef.current?.layers?.[0]?.character;
    const spine = char?.spine;
    if (!spine) return;

    const t = Math.min(Math.max(Number((pointerPosition ?? 0).toFixed(2)), 0), duration);
    setIsPlaying(false);
    setSelectedRecordClipId(null);
    setPointerPosition(t);

    const remaining = Math.max(0, duration - t);
    if (remaining === 0) return;

    const existingAtCursor = controlClips.find(
      (c) =>
        c.kind === kind &&
        c.animationName === animationName &&
        t >= c.startTime &&
        t < c.startTime + c.duration
    );

    if (existingAtCursor) {
      const next = controlClips.filter((c) => c.id !== existingAtCursor.id);
      setControlClips(next);
      setSelectedControlClipId(null);
      applyTimelineAtTime(
        spine,
        next,
        t,
        interpolateIkPose(animationsStackRef.current, t)
      );
      spine.skeleton.updateWorldTransform(Physics.none);
      return;
    }

    let anim = spine.skeleton.data.animations.find((a) => a?.name === animationName);
    if (!anim) {
      try {
        await char.assetManager.addAnimationToSpine(animationName);
        anim = spine.skeleton.data.animations.find((a) => a?.name === animationName);
      } catch (err) {
        console.error('Failed to load action animation:', err);
        showToast(`Couldn't load ${animationName.replace(/_/g, ' ')}`);
        return;
      }
    }

    if (!anim) {
      showToast(`Animation data is missing for ${animationName.replace(/_/g, ' ')}`);
      return;
    }

    const clipDur = Math.min(Math.max(anim.duration || 1, 0.25), remaining);
    const newClip = {
      id: generateId(6),
      kind,
      animationName,
      startTime: t,
      duration: Number(clipDur.toFixed(2)),
      loop: true,
    };

    const nextClips = [
      ...controlClips.filter(
        (c) =>
          c.kind !== kind ||
          c.startTime + c.duration <= newClip.startTime ||
          c.startTime >= newClip.startTime + newClip.duration
      ),
      newClip,
    ];

    setControlClips(nextClips);
    setSelectedControlClipId(newClip.id);
    applyTimelineAtTime(
      spine,
      nextClips,
      t,
      interpolateIkPose(animationsStackRef.current, t)
    );
    spine.skeleton.updateWorldTransform(Physics.none);
  };

  const sidebarOpen = Boolean(activePanel);

  return (
    <div className="ik-editor-root" role="dialog" aria-label="Custom Animation IK editor">
      {/* Top Header */}
      <header className="ik-animation-desktop-header">
        <div className="ik-animation-desktop-header__title">
          <strong>Custom Animation</strong>
          <span>IK editor</span>
        </div>
        <div className="ik-animation-desktop-header__actions">
          <button
            type="button"
            className="is-secondary"
            onClick={handleClearAll}
            disabled={isRecording}
          >
            <ClearAllIcon size={15} />
            Clear all
          </button>
          <button
            type="button"
            className="is-primary"
            onClick={() => setIsSaveModalOpen(true)}
            disabled={loadState === 'LOADING' || isRecording}
          >
            Save
          </button>
          <button
            type="button"
            className="is-close"
            aria-label="Close custom animation editor"
            onClick={() => (onClose ? onClose() : handleClearAll())}
            title={onClose ? 'Back to Studio' : 'Reset editor'}
          >
            <X size={12} />
          </button>
        </div>
      </header>

      {/* Main Middle Area (Canvas + Tool Rail + Actions Sidebar) */}
      <div
        style={{
          display: 'flex',
          position: 'absolute',
          left: 0,
          right: 0,
          top: `${HEADER_HEIGHT}px`,
          bottom: `${TIMELINE_HEIGHT}px`,
        }}
      >
        <div
          style={{
            position: 'relative',
            marginLeft: sidebarOpen ? 368 : 64,
            width: sidebarOpen ? 'calc(100% - 368px)' : 'calc(100% - 64px)',
            height: '100%',
            transition: 'margin-left 160ms ease, width 160ms ease',
          }}
        >
          <IkCanvasViewport
            isPanning={isPanning}
            onPanToggle={() => setIsPanning((p) => !p)}
            isSpacePressed={isSpacePressed}
          />
        </div>

        <ActionsSidebar
          activePanel={activePanel}
          onPanelChange={(p) => setActivePanel((prev) => (prev === p ? null : p))}
          selectedActions={selectedActions}
          onSelectAction={handleSelectAction}
        />
      </div>

      {/* Floating Playback & Keyframe Pill */}
      <PlaybackControls />

      {/* Bottom Timeline */}
      <TimelinePanel />

      {/* Save / Export Modal */}
      <SaveModal />

      {toast && (
        <div
          style={{
            position: 'fixed',
            top: 70,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 1000,
            padding: '8px 14px',
            borderRadius: 8,
            backgroundColor: '#24282c',
            border: '1px solid #34383e',
            color: '#f4f5f6',
            fontSize: 12,
            boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};

const StudioWorkspace = () => {
  const { ikModalState, closeIkEditor, handleSaveBakedAnimation, toast } = useStudio();

  return (
    <div className="studio-root">
      <StudioHeader />
      <div className="studio-workspace">
        <StudioLeftRail />
        <main className="studio-center">
          <StudioObjectToolbar />
          <StudioStageCanvas />
        </main>
        <StudioRightInspector />
      </div>
      <StudioTimeline />

      {toast && <div className="studio-toast">{toast.text}</div>}

      {ikModalState.open && (
        <div className="studio-ik-modal-overlay">
          <IkEditorProvider
            initialCharacterId={ikModalState.characterId}
            initialStructureId={ikModalState.structureId}
            onSaveBakedAnimation={handleSaveBakedAnimation}
            onClose={closeIkEditor}
          >
            <IkEditorShell />
          </IkEditorProvider>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <StudioProvider>
      <StudioWorkspace />
    </StudioProvider>
  );
}
