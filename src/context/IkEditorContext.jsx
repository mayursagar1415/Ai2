import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { DEFAULT_PIXELS_PER_SECOND } from '../utils/spineIkHelpers';

const IkEditorContext = createContext(null);

export const useIkEditor = () => {
  const ctx = useContext(IkEditorContext);
  if (!ctx) throw new Error('useIkEditor must be used inside IkEditorProvider');
  return ctx;
};

export const IkEditorProvider = ({ children }) => {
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
  const [presets, setPresets] = useState({ EXPRESSION: [], HAND: [], LEGS: [] });

  useEffect(() => {
    fetch('/assets/rig/presets_530242.json')
      .then((r) => r.json())
      .then((data) => {
        setPresets({
          EXPRESSION: data.EXPRESSION ?? [],
          HAND: data.HAND ?? [],
          LEGS: data.LEGS ?? [],
        });
      })
      .catch((err) => console.error('Failed to load presets:', err));
  }, []);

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
  };

  return (
    <IkEditorContext.Provider value={value}>{children}</IkEditorContext.Provider>
  );
};
