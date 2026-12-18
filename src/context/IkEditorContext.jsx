import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_CHARACTER,
  DEFAULT_PIXELS_PER_SECOND,
  getDefaultPoseForCharacter,
} from '../utils/spineIkHelpers';

const IkEditorContext = createContext(null);

export const useIkEditor = () => {
  const ctx = useContext(IkEditorContext);
  if (!ctx) throw new Error('useIkEditor must be used inside IkEditorProvider');
  return ctx;
};

export const IkEditorProvider = ({
  children,
  initialCharacterId = null,
  initialStructureId = null,
  onSaveBakedAnimation = null,
  onClose = null,
}) => {
  const editorRef = useRef(null);
  const selectorRef = useRef(null);
  const animationsStackRef = useRef({});

  const [loadState, setLoadState] = useState('LOADING');
  const [initialValues, setInitialValues] = useState({});
  const [pointerPosition, setPointerPosition] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [keyFrames, setKeyFrames] = useState([]);
  const [selectedKeyFrame, setSelectedKeyFrame] = useState(null);
  const [pixelsPerSecond, setPixelsPerSecond] = useState(DEFAULT_PIXELS_PER_SECOND);
  const [duration, setDuration] = useState(10);
  const [controlClips, setControlClips] = useState([]);
  const [selectedControlClipId, setSelectedControlClipId] = useState(null);
  const [recordClips, setRecordClips] = useState([]);
  const [selectedRecordClipId, setSelectedRecordClipId] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [title, setTitle] = useState('Custom Animation');
  const [fallbackPresets, setFallbackPresets] = useState({
    PRIMARY: [],
    EXPRESSION: [],
    HAND: [],
    LEGS: [],
  });
  const [structures, setStructures] = useState({});
  const [characters, setCharacters] = useState([DEFAULT_CHARACTER]);
  const [selectedCharacter, setSelectedCharacter] = useState(DEFAULT_CHARACTER);
  const [selectedPose, setSelectedPose] = useState(() =>
    getDefaultPoseForCharacter(DEFAULT_CHARACTER)
  );

  useEffect(() => {
    fetch('/assets/rig/presets_530242.json')
      .then((r) => r.json())
      .then((data) => {
        setFallbackPresets({
          PRIMARY: data.PRIMARY ?? [],
          EXPRESSION: data.EXPRESSION ?? [],
          HAND: data.HAND ?? [],
          LEGS: data.LEGS ?? [],
        });
      })
      .catch((err) => console.error('Failed to load fallback presets:', err));

    fetch('/assets/rig/autodraft_structures.json')
      .then((r) => r.json())
      .then((data) => {
        if (data && typeof data === 'object') {
          setStructures(data);
        }
      })
      .catch((err) => console.error('Failed to load structures:', err));

    fetch('/assets/rig/autodraft_rig_characters.json')
      .then((r) => r.json())
      .then((data) => {
        const list = data?.characters;
        if (Array.isArray(list) && list.length) {
          const filtered = list.filter(
            (c) =>
              c.id !== DEFAULT_CHARACTER.id &&
              Array.isArray(c.poses) &&
              c.poses.length > 0
          );
          const allChars = [DEFAULT_CHARACTER, ...filtered];
          setCharacters(allChars);
          if (initialCharacterId != null || initialStructureId != null) {
            const matchChar = allChars.find(
              (c) =>
                (initialCharacterId != null && c.id === initialCharacterId) ||
                (initialStructureId != null &&
                  c.poses?.some((p) => p.structure_id === initialStructureId))
            );
            if (matchChar) {
              setSelectedCharacter(matchChar);
              const matchPose =
                matchChar.poses?.find((p) => p.structure_id === initialStructureId) ||
                getDefaultPoseForCharacter(matchChar);
              if (matchPose) setSelectedPose(matchPose);
            }
          }
        }
      })
      .catch((err) => console.error('Failed to load characters catalog:', err));
  }, []);

  const presets = useMemo(() => {
    const structId = selectedPose?.structure_id ?? 530242;
    const structAnims = structures[String(structId)]?.animations;
    if (structAnims) {
      return {
        PRIMARY: structAnims.PRIMARY ?? [],
        EXPRESSION: structAnims.EXPRESSION ?? [],
        HAND: structAnims.HAND ?? [],
        LEGS: structAnims.LEGS ?? [],
      };
    }
    return fallbackPresets;
  }, [fallbackPresets, selectedPose, structures]);

  const resetTimelineState = () => {
    setIsPlaying(false);
    setPointerPosition(0);
    setKeyFrames([]);
    setSelectedKeyFrame(null);
    setControlClips([]);
    setSelectedControlClipId(null);
    setRecordClips([]);
    setSelectedRecordClipId(null);
    setIsRecording(false);
    animationsStackRef.current = {};
  };

  const selectCharacter = (charEntry) => {
    resetTimelineState();
    setSelectedCharacter(charEntry);
    setSelectedPose(getDefaultPoseForCharacter(charEntry));
  };

  const selectPose = (poseEntry) => {
    resetTimelineState();
    setSelectedPose(poseEntry);
  };

  const value = {
    editorRef,
    selectorRef,
    animationsStackRef,
    loadState,
    setLoadState,
    initialValues,
    setInitialValues,
    pointerPosition,
    setPointerPosition,
    isPlaying,
    setIsPlaying,
    keyFrames,
    setKeyFrames,
    selectedKeyFrame,
    setSelectedKeyFrame,
    pixelsPerSecond,
    setPixelsPerSecond,
    duration,
    setDuration,
    controlClips,
    setControlClips,
    selectedControlClipId,
    setSelectedControlClipId,
    recordClips,
    setRecordClips,
    selectedRecordClipId,
    setSelectedRecordClipId,
    isRecording,
    setIsRecording,
    isSaveModalOpen,
    setIsSaveModalOpen,
    title,
    setTitle,
    presets,
    characters,
    selectedCharacter,
    selectedPose,
    selectCharacter,
    selectPose,
    onSaveBakedAnimation,
    onClose,
  };

  return (
    <IkEditorContext.Provider value={value}>{children}</IkEditorContext.Provider>
  );
};
