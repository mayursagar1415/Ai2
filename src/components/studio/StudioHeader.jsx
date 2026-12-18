import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Download,
  FileJson,
  Film,
  Pencil,
  Save,
  Sparkles,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';

const nextFrame = () => new Promise((r) => requestAnimationFrame(r));

export const StudioHeader = () => {
  const {
    projectTitle,
    setProjectTitle,
    selectedLayer,
    openIkEditorForLayer,
    stageCanvasRef,
    scenes,
    setCurrentSceneId,
    setSelectedLayerId,
    loadProjectFromUrl,
    setIsPlaying,
    setTime,
    showToast,
  } = useStudio();

  const [exportingVideo, setExportingVideo] = useState(false);
  const [renderProgress, setRenderProgress] = useState('');

  const handleExportJson = () => {
    const payload = {
      title: projectTitle,
      version: '2.0',
      canvasAspectRatio: '16:9',
      scenes,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(projectTitle || 'autodraft-project').replace(/\s+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Project saved as JSON');
  };

  const handleExportFullMovie = async () => {
    const canvas = stageCanvasRef.current;
    if (!canvas) {
      showToast('Stage canvas not ready', 'error');
      return;
    }
    try {
      setExportingVideo(true);
      setIsPlaying(false);
      setSelectedLayerId(null);
      window.__isRenderingMovie = true;

      await fetch('/api/render-movie/start', { method: 'POST' });

      const fps = 10;
      let frameIdx = 0;
      const totalFrames = scenes.reduce((sum, s) => sum + Math.round((s.duration || 10) * fps), 0);

      for (let si = 0; si < scenes.length; si++) {
        const sc = scenes[si];
        setCurrentSceneId(sc.id);
        setTime(0);
        // Wait for scene assets (characters/backgrounds) to mount and draw
        await new Promise((r) => setTimeout(r, 500));

        const count = Math.round((sc.duration || 10) * fps);
        for (let f = 0; f < count; f++) {
          const t = Number((f / fps).toFixed(3));
          setTime(t);
          await nextFrame();

          const blob = await new Promise((resolve) =>
            stageCanvasRef.current.toBlob(resolve, 'image/jpeg', 0.85)
          );
          await fetch(`/api/render-movie/frame?index=${frameIdx}`, {
            method: 'POST',
            body: blob,
          });
          frameIdx++;
          if (frameIdx % 30 === 0) {
            setRenderProgress(`${Math.round((frameIdx / totalFrames) * 100)}%`);
          }
        }
      }

      setRenderProgress('Muxing MP4...');
      const fin = await fetch('/api/render-movie/finish', { method: 'POST' }).then((r) => r.json());
      if (!fin.ok) throw new Error(fin.error || 'FFmpeg failed');
      showToast(`Rendered 4-min MP4: ${fin.output}`);
    } catch (err) {
      console.error('Render movie failed:', err);
      showToast(`Render failed: ${err.message}`, 'error');
    } finally {
      window.__isRenderingMovie = false;
      setExportingVideo(false);
      setRenderProgress('');
    }
  };

  return (
    <header className="studio-header">
      <div className="studio-header-left">
        <button type="button" className="studio-icon-btn" title="Autodraft Studio">
          <ArrowLeft size={16} />
        </button>

        <div className="studio-title-wrap">
          <input
            type="text"
            className="studio-title-input"
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            aria-label="Project Title"
          />
          <Pencil size={12} className="studio-title-pencil" />
        </div>

        <span className="studio-id-badge">ID: 22529029</span>

        <button
          type="button"
          className="studio-btn-ghost"
          onClick={() => loadProjectFromUrl('/assets/story/samosa_story_4min.json')}
          title="Load 4-Minute Samosa Moral Story (12 Scenes)"
        >
          <BookOpen size={14} />
          <span>Load 4-Min Story</span>
        </button>
      </div>

      <div className="studio-header-right">
        {selectedLayer?.type === 'SPINE' && (
          <button
            type="button"
            className="studio-btn-ik"
            onClick={() => openIkEditorForLayer(selectedLayer)}
          >
            <Sparkles size={14} />
            <span>Anim IK</span>
          </button>
        )}

        <button type="button" className="studio-btn-ghost" onClick={handleExportJson}>
          <Save size={14} />
          <span>Save</span>
        </button>

        <button type="button" className="studio-btn-ghost" onClick={handleExportJson}>
          <FileJson size={14} />
          <span>JSON</span>
        </button>

        <button
          type="button"
          className="studio-btn-primary"
          disabled={exportingVideo}
          onClick={handleExportFullMovie}
        >
          {exportingVideo ? <Film size={14} /> : <Download size={14} />}
          <span>{exportingVideo ? `Rendering ${renderProgress}` : 'Render MP4'}</span>
        </button>
      </div>
    </header>
  );
};
