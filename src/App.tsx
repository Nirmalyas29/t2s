import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  AudioWaveform,
  Captions,
  Check,
  Copy,
  Download,
  Film,
  FolderOpen,
  Headphones,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  Mic,
  Music,
  Play,
  Plus,
  RefreshCw,
  Settings2,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import {
  ASPECT_RATIOS,
  BGM_PRESETS,
  CAPTION_STYLES,
  DEFAULT_ASPECT_RATIO,
  DEFAULT_BGM_DB,
  DEFAULT_CAPTION_STYLE,
  DEFAULT_MODE,
  DEFAULT_OUTPUT_FORMAT,
  DEFAULT_REEL_TONE,
  DEFAULT_TARGET_LANG,
  DEFAULT_VISUAL_STYLE,
  DEFAULT_VOICE,
  LANGUAGES,
  PROCESSING_MODES,
  REEL_TONES,
  REEL_TONE_DETAILS,
  SFX_OPTIONS,
  VISUAL_STYLES,
  formatLanguageLabel,
  getLanguageByCode,
} from './data/languages';
import type {
  ActiveJobMeta,
  AspectRatio,
  CaptionStyle,
  JobStatusResponse,
  OutputFormat,
  ProcessingMode,
  ReelTone,
  SavedProject,
  StoryboardScene,
  VisualStyle,
} from './types/studio';
import {
  StudioApiError,
  buildOutputFilename,
  buildSrtFilename,
  clearApiUrlOverride,
  draftStoryboard,
  fetchJobStatus,
  generateAiScript,
  getBgmPreviewUrl,
  getDownloadUrl,
  getSrtDownloadUrl,
  loadSavedApiUrl,
  previewNarratorVoice,
  regenerateSceneVisual,
  renderStoryboardJob,
  resolveSceneImageUrl,
  saveApiUrlOverride,
} from './utils/api';
import { ServerSettingsBar } from './components/ServerSettingsBar';

const POLL_INTERVAL_MS = 3000;
const PROJECTS_STORAGE_KEY = 'indic_studio_projects_v1';
const PASSCODE_STORAGE_KEY = 'indic_studio_passcode';

function loadProjects(): SavedProject[] {
  try {
    const raw = window.localStorage.getItem(PROJECTS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedProject[]) : [];
  } catch {
    return [];
  }
}

function saveProjects(projects: SavedProject[]) {
  try {
    window.localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects.slice(0, 12)));
  } catch {
    // ignore quota errors
  }
}

function makeDefaultScenes(voice: string): StoryboardScene[] {
  return [
    {
      id: 'sc_1',
      text: 'क्या आपने कभी सोचा है कि सुबह 5 बजे उठने से क्या बदलता है?',
      caption: 'Kya aapne kabhi socha hai?',
      voice,
      sfx_cue: 'none',
      visual_prompt: 'Cute 2D Indian cartoon character stretching near a sunny window at 5 AM, energetic flat vector art',
      image_file: '',
      image_url: '',
    },
    {
      id: 'sc_2',
      text: 'पहला दिन मुश्किल होता है, लेकिन सातवें दिन आप खुद पर गर्व करेंगे!',
      caption: 'Saatve din aap khud par garv karenge!',
      voice,
      sfx_cue: 'yeah_boy',
      visual_prompt: 'Confident smiling 2D Indian cartoon character celebrating with coffee at a desk, warm sunrise light',
      image_file: '',
      image_url: '',
    },
  ];
}

export default function App() {
  // Backend URL & Passcode
  const initialConfig = useMemo(() => loadSavedApiUrl(), []);
  const [apiUrl, setApiUrl] = useState<string>(initialConfig.url);
  const [isApiOverridden, setIsApiOverridden] = useState<boolean>(initialConfig.isOverridden);
  const [isServerSettingsOpen, setIsServerSettingsOpen] = useState<boolean>(false);
  const [passcode, setPasscode] = useState<string>(() => {
    try {
      return window.localStorage.getItem(PASSCODE_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  // Saved Projects
  const [projects, setProjects] = useState<SavedProject[]>(() => loadProjects());
  const [projectId, setProjectId] = useState<string>(() => `proj_${Date.now()}`);
  const [projectTitle, setProjectTitle] = useState<string>('Untitled Indic Reel');
  const [showProjectsMenu, setShowProjectsMenu] = useState<boolean>(false);

  // Studio Settings
  const [targetLang, setTargetLang] = useState<string>(DEFAULT_TARGET_LANG);
  const [voice, setVoice] = useState<string>(DEFAULT_VOICE);
  const [mode, setMode] = useState<ProcessingMode>(DEFAULT_MODE);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>(DEFAULT_OUTPUT_FORMAT === 'audio' ? 'video' : 'video');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(DEFAULT_ASPECT_RATIO);
  const [visualStyle, setVisualStyle] = useState<VisualStyle>(DEFAULT_VISUAL_STYLE);
  const [reelTone, setReelTone] = useState<ReelTone>(DEFAULT_REEL_TONE);
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>(DEFAULT_CAPTION_STYLE);
  const [enableSfx, setEnableSfx] = useState<boolean>(true);
  const [burnSubtitles, setBurnSubtitles] = useState<boolean>(true);
  const [bgmPreset, setBgmPreset] = useState<string>('upbeat_comedy');
  const [customBgmFile, setCustomBgmFile] = useState<File | null>(null);
  const [bgmDb, setBgmDb] = useState<number>(DEFAULT_BGM_DB);
  const [previewLimit, setPreviewLimit] = useState<boolean>(true);

  // Script & Storyboard State
  const [aiIdea, setAiIdea] = useState<string>('');
  const [aiDurationSec, setAiDurationSec] = useState<number>(35);
  const [scriptText, setScriptText] = useState<string>('');
  const [draftId, setDraftId] = useState<string>('local');
  const [scenes, setScenes] = useState<StoryboardScene[]>(() => makeDefaultScenes(DEFAULT_VOICE));
  const [selectedSceneIdx, setSelectedSceneIdx] = useState<number>(0);

  // Async action states
  const [isDraftingScript, setIsDraftingScript] = useState<boolean>(false);
  const [isBuildingStoryboard, setIsBuildingStoryboard] = useState<boolean>(false);
  const [isRegeneratingImage, setIsRegeneratingImage] = useState<boolean>(false);
  const [isPreviewingVoice, setIsPreviewingVoice] = useState<boolean>(false);
  const [playingBgmId, setPlayingBgmId] = useState<string | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<boolean>(false);

  // Render / Export Job State
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [activeJob, setActiveJob] = useState<ActiveJobMeta | null>(null);
  const [jobStatus, setJobStatus] = useState<JobStatusResponse | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const targetLangObj = useMemo(() => getLanguageByCode(targetLang), [targetLang]);
  const availableVoices = targetLangObj.voices;
  const toneDetail = REEL_TONE_DETAILS[reelTone];
  const selectedScene = scenes[selectedSceneIdx] ?? scenes[0];

  // Wake up Render silently on load
  useEffect(() => {
    if (!apiUrl) return;
    const ctrl = new AbortController();
    fetch(`${apiUrl}/`, { method: 'GET', signal: ctrl.signal }).catch(() => {});
    return () => ctrl.abort();
  }, [apiUrl]);

  // Persist passcode locally
  useEffect(() => {
    try {
      window.localStorage.setItem(PASSCODE_STORAGE_KEY, passcode);
    } catch {
      // ignore
    }
  }, [passcode]);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  // Poll render status
  useEffect(() => {
    if (!activeJob) {
      stopPolling();
      return;
    }
    let cancelled = false;
    let transientErrors = 0;

    const runPoll = async () => {
      if (cancelled) return;
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const statusData = await fetchJobStatus(activeJob.apiBaseUrl, activeJob.jobId, controller.signal);
        if (cancelled) return;
        transientErrors = 0;
        setJobStatus(statusData);
        setExportError(null);
        if (statusData.status === 'completed' || statusData.status === 'failed') {
          if (statusData.status === 'failed') {
            setExportError(statusData.error || 'Render failed on server.');
          }
          return;
        }
        pollTimerRef.current = window.setTimeout(runPoll, POLL_INTERVAL_MS);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const isTransient = !(err instanceof StudioApiError) || err.isNetworkError || (err.status !== undefined && err.status >= 500);
        if (isTransient && transientErrors < 3) {
          transientErrors += 1;
          pollTimerRef.current = window.setTimeout(runPoll, POLL_INTERVAL_MS * 2);
          return;
        }
        setExportError(err instanceof Error ? err.message : 'Lost connection to Render server.');
      }
    };
    runPoll();
    return () => {
      cancelled = true;
      stopPolling();
    };
  }, [activeJob, stopPolling]);

  const handleSaveProject = () => {
    const entry: SavedProject = {
      id: projectId,
      title: projectTitle.trim() || 'Untitled Indic Reel',
      updatedAt: Date.now(),
      draftId,
      scriptText,
      scenes,
      targetLang,
      voice,
      reelTone,
      visualStyle,
      aspectRatio,
      captionStyle,
      outputFormat,
      bgmPreset,
      bgmDb,
    };
    const next = [entry, ...projects.filter((p) => p.id !== projectId)];
    setProjects(next);
    saveProjects(next);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleLoadProject = (proj: SavedProject) => {
    setProjectId(proj.id);
    setProjectTitle(proj.title);
    setDraftId(proj.draftId);
    setScriptText(proj.scriptText);
    setScenes(proj.scenes.length ? proj.scenes : makeDefaultScenes(proj.voice));
    setSelectedSceneIdx(0);
    setTargetLang(proj.targetLang);
    setVoice(proj.voice);
    setReelTone(proj.reelTone);
    setVisualStyle(proj.visualStyle);
    setAspectRatio(proj.aspectRatio);
    setCaptionStyle(proj.captionStyle);
    setOutputFormat(proj.outputFormat);
    setBgmPreset(proj.bgmPreset);
    setBgmDb(proj.bgmDb);
    setShowProjectsMenu(false);
  };

  const handleTargetLangChange = (code: string) => {
    setTargetLang(code);
    const nextLang = getLanguageByCode(code);
    if (!nextLang.voices.includes(voice)) {
      const nextVoice = nextLang.voices[0];
      setVoice(nextVoice);
      setScenes((prev) => prev.map((s) => ({ ...s, voice: nextVoice })));
    }
  };

  const requirePasscode = () => {
    if (!passcode.trim()) {
      setToastError('Enter your Team Passcode in the right Inspector panel first.');
      return false;
    }
    return true;
  };

  const handleAiDraftScript = async () => {
    setToastError(null);
    if (!aiIdea.trim()) {
      setToastError('Enter a 1-line topic or idea first.');
      return;
    }
    if (!requirePasscode()) return;
    setIsDraftingScript(true);
    try {
      const generated = await generateAiScript(apiUrl, {
        idea: aiIdea.trim(),
        targetLang,
        reelTone,
        durationSec: aiDurationSec,
        passcode,
      });
      setScriptText(generated);
      setMode('already_translated');
      setProjectTitle(aiIdea.trim().slice(0, 42));
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Failed to generate script.');
    } finally {
      setIsDraftingScript(false);
    }
  };

  const handleBuildStoryboard = async () => {
    setToastError(null);
    const sourceText = scriptText.trim() || scenes.map((s) => s.text).join('\n');
    if (!sourceText) {
      setToastError('Write or generate a script first.');
      return;
    }
    if (!requirePasscode()) return;
    setIsBuildingStoryboard(true);
    try {
      const res = await draftStoryboard(apiUrl, {
        scriptText: sourceText,
        targetLang,
        voice,
        mode,
        reelTone,
        visualStyle,
        aspectRatio,
        enableSfx: enableSfx && toneDetail.allowsSfx,
        preview: previewLimit,
        passcode,
      });
      setDraftId(res.draft_id);
      if (res.scenes.length > 0) {
        setScenes(res.scenes);
        setSelectedSceneIdx(0);
      }
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Failed to build storyboard.');
    } finally {
      setIsBuildingStoryboard(false);
    }
  };

  const handleRegenerateVisual = async () => {
    if (!selectedScene) return;
    setToastError(null);
    if (!requirePasscode()) return;
    setIsRegeneratingImage(true);
    try {
      const res = await regenerateSceneVisual(apiUrl, {
        draftId: draftId || 'custom',
        prompt: selectedScene.visual_prompt || selectedScene.text,
        aspectRatio,
        passcode,
      });
      setScenes((prev) =>
        prev.map((s, idx) =>
          idx === selectedSceneIdx
            ? { ...s, image_file: res.image_file, image_url: res.image_url }
            : s
        )
      );
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Could not regenerate scene image.');
    } finally {
      setIsRegeneratingImage(false);
    }
  };

  const handlePreviewVoice = async () => {
    setToastError(null);
    if (!requirePasscode()) return;
    setIsPreviewingVoice(true);
    try {
      const url = await previewNarratorVoice(apiUrl, { voice, targetLang, passcode });
      if (audioPreviewRef.current) {
        audioPreviewRef.current.src = url;
        await audioPreviewRef.current.play();
      }
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Voice preview failed.');
    } finally {
      setIsPreviewingVoice(false);
    }
  };

  const handleToggleBgmPreview = (presetId: string) => {
    if (!audioPreviewRef.current) return;
    if (playingBgmId === presetId) {
      audioPreviewRef.current.pause();
      setPlayingBgmId(null);
      return;
    }
    audioPreviewRef.current.src = getBgmPreviewUrl(apiUrl, presetId);
    audioPreviewRef.current.play().catch(() => {});
    setPlayingBgmId(presetId);
  };

  const handleExportFinal = async () => {
    setToastError(null);
    setExportError(null);
    if (!scenes.length) {
      setToastError('Add at least one scene before exporting.');
      return;
    }
    if (!requirePasscode()) return;

    stopPolling();
    setIsExporting(true);
    setActiveJob(null);
    setJobStatus(null);
    try {
      const { job_id } = await renderStoryboardJob(apiUrl, {
        scenes,
        targetLang,
        bgmPreset,
        bgmFile: customBgmFile,
        bgmDb,
        outputFormat,
        reelTone,
        enableSfx: enableSfx && toneDetail.allowsSfx,
        burnSubtitles,
        aspectRatio,
        captionStyle,
        passcode,
      });
      setJobStatus({ status: 'queued', current: 0, total: scenes.length });
      setActiveJob({
        jobId: job_id,
        apiBaseUrl: apiUrl,
        bookName: `${projectTitle}.txt`,
        bgmName: customBgmFile ? customBgmFile.name : bgmPreset,
        sourceLang: targetLang,
        targetLang,
        voice,
        mode,
        bgmDb,
        preview: previewLimit,
        outputFormat,
        visualStyle,
        reelTone,
        aspectRatio,
        captionStyle,
        startedAt: Date.now(),
      });
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Export failed to start.');
    } finally {
      setIsExporting(false);
    }
  };

  // Scene CRUD helpers
  const updateScene = (idx: number, patch: Partial<StoryboardScene>) => {
    setScenes((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const addScene = () => {
    const next: StoryboardScene = {
      id: `sc_${Date.now()}`,
      text: '',
      caption: '',
      voice,
      sfx_cue: 'none',
      visual_prompt: '2D Indian cartoon character speaking expressively in a colorful relatable scene',
      image_file: '',
      image_url: '',
    };
    setScenes((prev) => [...prev, next]);
    setSelectedSceneIdx(scenes.length);
  };

  const duplicateScene = (idx: number) => {
    const copy = { ...scenes[idx], id: `sc_${Date.now()}` };
    const next = [...scenes.slice(0, idx + 1), copy, ...scenes.slice(idx + 1)];
    setScenes(next);
    setSelectedSceneIdx(idx + 1);
  };

  const deleteScene = (idx: number) => {
    if (scenes.length <= 1) return;
    const next = scenes.filter((_, i) => i !== idx);
    setScenes(next);
    setSelectedSceneIdx(Math.max(0, Math.min(selectedSceneIdx, next.length - 1)));
  };

  const moveScene = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= scenes.length) return;
    const next = [...scenes];
    [next[idx], next[target]] = [next[target], next[idx]];
    setScenes(next);
    setSelectedSceneIdx(target);
  };

  const captionOverlayClass =
    captionStyle === 'white_box'
      ? 'bg-[#121218]/90 text-white px-3 py-1.5 rounded-md font-bold'
      : captionStyle === 'neon_cyan'
        ? 'text-[#00FFFF] font-extrabold drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]'
        : captionStyle === 'minimal_clean'
          ? 'text-white font-semibold drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]'
          : 'text-[#FFEE00] font-extrabold drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]';

  const downloadUrl = activeJob ? getDownloadUrl(activeJob.apiBaseUrl, activeJob.jobId) : '';
  const srtUrl = activeJob ? getSrtDownloadUrl(activeJob.apiBaseUrl, activeJob.jobId) : '';
  const isRenderRunning =
    isExporting || (activeJob !== null && !exportError && jobStatus?.status !== 'completed' && jobStatus?.status !== 'failed');

  return (
    <div className="min-h-screen bg-[#0B0B0E] text-[#F4F4F6] flex flex-col">
      <audio ref={audioPreviewRef} onEnded={() => setPlayingBgmId(null)} className="hidden" />

      {/* TOP STUDIO BAR */}
      <header className="h-14 border-b border-white/[0.08] bg-[#111116] px-4 flex items-center justify-between gap-3 sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#F6BE6E] to-[#E59A3C] flex items-center justify-center shrink-0">
            <AudioWaveform className="w-4 h-4 text-[#0B0B0E]" />
          </div>
          <input
            type="text"
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            aria-label="Project title"
            className="bg-transparent text-sm font-semibold text-[#F4F4F6] focus:outline-none focus:bg-white/[0.05] px-2 py-1 rounded-md w-44 sm:w-56 truncate"
          />
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowProjectsMenu((v) => !v)}
              className="h-8 px-2.5 rounded-md bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-[#C9C9D3] inline-flex items-center gap-1.5"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#E59A3C]" />
              <span className="hidden md:inline">Projects ({projects.length})</span>
            </button>
            {showProjectsMenu && (
              <div className="absolute left-0 mt-1.5 w-64 rounded-xl bg-[#16161D] border border-white/[0.1] shadow-2xl p-2 z-40 space-y-1">
                <button
                  type="button"
                  onClick={handleSaveProject}
                  className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium text-[#E59A3C] hover:bg-white/[0.05] flex items-center gap-2"
                >
                  {savedNotice ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>{savedNotice ? 'Saved to Browser!' : 'Save Current Project'}</span>
                </button>
                <div className="border-t border-white/[0.07] my-1" />
                {projects.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-[#7F7F8D]">No saved projects yet.</p>
                ) : (
                  projects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleLoadProject(p)}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs text-[#D4D4DC] hover:bg-white/[0.06] truncate"
                    >
                      {p.title} <span className="text-[#7F7F8D]">· {p.scenes.length} scenes</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* Format & Aspect Quick Controls */}
        <div className="hidden lg:flex items-center gap-2">
          <div className="inline-flex p-0.5 rounded-lg bg-[#0B0B0E] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setOutputFormat('video')}
              className={`h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 ${
                outputFormat === 'video' ? 'bg-[#E59A3C]/20 text-[#F4F4F6]' : 'text-[#8E8E9B]'
              }`}
            >
              <Film className="w-3.5 h-3.5" /> Video Reel
            </button>
            <button
              type="button"
              onClick={() => setOutputFormat('audio')}
              className={`h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 ${
                outputFormat === 'audio' ? 'bg-[#E59A3C]/20 text-[#F4F4F6]' : 'text-[#8E8E9B]'
              }`}
            >
              <Headphones className="w-3.5 h-3.5" /> Audio Story
            </button>
          </div>
          {outputFormat === 'video' && (
            <div className="inline-flex p-0.5 rounded-lg bg-[#0B0B0E] border border-white/[0.08]">
              {ASPECT_RATIOS.map((ar) => (
                <button
                  key={ar.value}
                  type="button"
                  onClick={() => setAspectRatio(ar.value)}
                  className={`h-7 px-2.5 rounded-md text-xs font-mono ${
                    aspectRatio === ar.value ? 'bg-white/[0.12] text-[#F4F4F6]' : 'text-[#8E8E9B]'
                  }`}
                >
                  {ar.value}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsServerSettingsOpen((v) => !v)}
            className="h-8 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-[#C9C9D3] inline-flex items-center gap-1.5"
          >
            <Settings2 className="w-3.5 h-3.5 text-[#E59A3C]" />
            <span className="hidden sm:inline">Server</span>
          </button>
          <button
            type="button"
            onClick={handleExportFinal}
            disabled={isRenderRunning}
            className="h-8 px-4 rounded-lg bg-[#E59A3C] hover:bg-[#EEAA54] text-[#0B0B0E] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {isRenderRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>{isRenderRunning ? 'Rendering…' : `Export ${outputFormat === 'video' ? 'MP4' : 'MP3'}`}</span>
          </button>
        </div>
      </header>

      {isServerSettingsOpen && (
        <div className="px-4 py-3 border-b border-white/[0.08] bg-[#0F0F14]">
          <ServerSettingsBar
            apiUrl={apiUrl}
            isOverridden={isApiOverridden}
            isOpen={true}
            onToggleOpen={() => setIsServerSettingsOpen(false)}
            onSaveApiUrl={(u) => {
              setApiUrl(saveApiUrlOverride(u));
              setIsApiOverridden(true);
            }}
            onResetApiUrl={() => {
              setApiUrl(clearApiUrlOverride());
              setIsApiOverridden(false);
            }}
            disabled={isRenderRunning}
          />
        </div>
      )}

      {toastError && (
        <div className="mx-4 mt-3 px-4 py-2.5 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/40 text-xs text-[#FCA5A5] flex items-center justify-between">
          <span>{toastError}</span>
          <button type="button" onClick={() => setToastError(null)} className="font-semibold ml-4">Dismiss</button>
        </div>
      )}

      {/* 3-PANE FLIKI-STYLE STUDIO WORKSPACE */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* LEFT PANE: AI Script & Scene Cards (4 cols) */}
        <section className="lg:col-span-4 border-r border-white/[0.08] bg-[#0E0E13] flex flex-col max-h-[calc(100vh-3.5rem)] overflow-y-auto p-4 space-y-4">
          {/* AI Idea-to-Script Box */}
          <div className="rounded-xl bg-[#15151C] border border-white/[0.08] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F4F4F6] inline-flex items-center gap-1.5">
                <Wand2 className="w-3.5 h-3.5 text-[#E59A3C]" /> AI Idea-to-Script
              </span>
              <select
                value={aiDurationSec}
                onChange={(e) => setAiDurationSec(Number(e.target.value))}
                className="bg-[#0E0E13] border border-white/[0.1] rounded px-2 py-0.5 text-[11px] text-[#D4D4DC]"
              >
                <option value={30}>30s Reel</option>
                <option value={45}>45s Reel</option>
                <option value={60}>60s Reel</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={aiIdea}
                onChange={(e) => setAiIdea(e.target.value)}
                placeholder="e.g. Funny skit about Kolkata monsoon traffic..."
                className="flex-1 h-9 px-3 rounded-lg bg-[#0E0E13] border border-white/[0.1] text-xs text-[#F4F4F6] placeholder:text-[#636370] focus:outline-none focus:border-[#E59A3C]"
              />
              <button
                type="button"
                onClick={handleAiDraftScript}
                disabled={isDraftingScript}
                className="h-9 px-3 rounded-lg bg-[#E59A3C] hover:bg-[#EEAA54] text-[#0B0B0E] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
              >
                {isDraftingScript ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>Draft</span>
              </button>
            </div>
            <textarea
              rows={3}
              value={scriptText}
              onChange={(e) => setScriptText(e.target.value)}
              placeholder="Paste any script here or click Draft above, then click Auto-Build Scenes..."
              className="w-full p-2.5 rounded-lg bg-[#0E0E13] border border-white/[0.08] text-xs text-[#F4F4F6] placeholder:text-[#636370] focus:outline-none focus:border-[#E59A3C]"
            />
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#A1A1AE] cursor-pointer">
                <input
                  type="checkbox"
                  checked={previewLimit}
                  onChange={(e) => setPreviewLimit(e.target.checked)}
                  className="accent-[#E59A3C]"
                />
                <span>Fast Preview (first 4 scenes)</span>
              </label>
              <button
                type="button"
                onClick={handleBuildStoryboard}
                disabled={isBuildingStoryboard}
                className="h-8 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-xs font-semibold text-[#F4F4F6] inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {isBuildingStoryboard ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5 text-[#E59A3C]" />}
                <span>{isBuildingStoryboard ? 'Generating Scenes…' : 'Auto-Build Scenes'}</span>
              </button>
            </div>
          </div>

          {/* Scene Cards */}
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#8E8E9B]">
              Scenes ({scenes.length}) — Multi-Speaker
            </h2>
            <button
              type="button"
              onClick={addScene}
              className="h-7 px-2.5 rounded-md bg-white/[0.05] hover:bg-white/[0.1] text-xs text-[#E59A3C] inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Scene
            </button>
          </div>

          <div className="space-y-3">
            {scenes.map((sc, idx) => {
              const active = idx === selectedSceneIdx;
              return (
                <div
                  key={sc.id}
                  onClick={() => setSelectedSceneIdx(idx)}
                  className={`rounded-xl border p-3 space-y-2.5 cursor-pointer transition-colors ${
                    active ? 'bg-[#181822] border-[#E59A3C]/70' : 'bg-[#13131A] border-white/[0.07] hover:border-white/[0.16]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-semibold text-[#E59A3C]">SCENE {idx + 1}</span>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={(e) => { e.stopPropagation(); moveScene(idx, -1); }} className="p-1 text-[#8E8E9B] hover:text-white" title="Move up"><ArrowUp className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={(e) => { e.stopPropagation(); moveScene(idx, 1); }} className="p-1 text-[#8E8E9B] hover:text-white" title="Move down"><ArrowDown className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={(e) => { e.stopPropagation(); duplicateScene(idx); }} className="p-1 text-[#8E8E9B] hover:text-white" title="Duplicate"><Copy className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={(e) => { e.stopPropagation(); deleteScene(idx); }} className="p-1 text-[#8E8E9B] hover:text-[#F87171]" title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={sc.text}
                    onChange={(e) => updateScene(idx, { text: e.target.value })}
                    placeholder="Narration line for this scene..."
                    className="w-full p-2 rounded-lg bg-[#0D0D12] border border-white/[0.08] text-xs text-[#F4F4F6] focus:outline-none focus:border-[#E59A3C]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={sc.voice}
                      onChange={(e) => updateScene(idx, { voice: e.target.value })}
                      aria-label="Scene voice"
                      className="h-8 px-2 rounded-md bg-[#0D0D12] border border-white/[0.08] text-[11px] text-[#D4D4DC]"
                    >
                      {availableVoices.map((v) => (
                        <option key={v} value={v}>Voice: {v}</option>
                      ))}
                    </select>
                    <select
                      value={sc.sfx_cue}
                      onChange={(e) => updateScene(idx, { sfx_cue: e.target.value })}
                      aria-label="Scene SFX"
                      className="h-8 px-2 rounded-md bg-[#0D0D12] border border-white/[0.08] text-[11px] text-[#D4D4DC]"
                    >
                      {SFX_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* CENTER PANE: Live Canvas + Filmstrip Rail + Render Output (5 cols) */}
        <section className="lg:col-span-5 bg-[#0B0B0E] flex flex-col justify-between p-5 space-y-4">
          {/* Active Render / Completed Player Banner */}
          {(isRenderRunning || activeJob || exportError) && (
            <div className="rounded-xl bg-[#14141B] border border-[#E59A3C]/40 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#F4F4F6]">
                  {jobStatus?.status === 'completed'
                    ? 'Export Ready!'
                    : exportError
                      ? 'Export Error'
                      : `Rendering: ${jobStatus?.status ?? 'queued'} (${jobStatus?.current ?? 0}/${jobStatus?.total ?? scenes.length})`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    stopPolling();
                    setActiveJob(null);
                    setJobStatus(null);
                    setExportError(null);
                  }}
                  className="text-[11px] text-[#8E8E9B] hover:text-white"
                >
                  Close
                </button>
              </div>
              {exportError && <p className="text-xs text-[#FCA5A5]">{exportError}</p>}
              {isRenderRunning && (
                <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
                  <div className="h-full bg-[#E59A3C] animate-pulse w-2/3 rounded-full" />
                </div>
              )}
              {jobStatus?.status === 'completed' && activeJob && (
                <div className="space-y-3">
                  {activeJob.outputFormat === 'video' ? (
                    <video controls playsInline src={downloadUrl} className="w-full max-h-72 rounded-lg bg-black" />
                  ) : (
                    <audio controls src={downloadUrl} className="w-full" />
                  )}
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={downloadUrl}
                      download={buildOutputFilename(activeJob.bookName, activeJob.targetLang, activeJob.voice, activeJob.outputFormat)}
                      className="h-9 px-4 rounded-lg bg-[#E59A3C] text-[#0B0B0E] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" /> Download {activeJob.outputFormat === 'video' ? 'MP4' : 'MP3'}
                    </a>
                    {jobStatus.hasSrt && (
                      <a
                        href={srtUrl}
                        download={buildSrtFilename(activeJob.bookName, activeJob.targetLang)}
                        className="h-9 px-3.5 rounded-lg bg-white/[0.08] text-xs font-medium text-[#F4F4F6] inline-flex items-center gap-1.5"
                      >
                        <Captions className="w-3.5 h-3.5 text-[#E59A3C]" /> Download .SRT
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Live Scene Preview Canvas */}
          <div className="flex-1 flex flex-col items-center justify-center space-y-3">
            <div
              className={`relative rounded-2xl overflow-hidden bg-[#14141B] border border-white/[0.1] shadow-2xl flex items-center justify-center ${
                aspectRatio === '16:9'
                  ? 'w-full aspect-video'
                  : aspectRatio === '1:1'
                    ? 'w-full max-w-[340px] aspect-square'
                    : 'w-full max-w-[260px] aspect-[9/16]'
              }`}
            >
              {selectedScene?.image_url ? (
                <img
                  src={resolveSceneImageUrl(apiUrl, selectedScene.image_url)}
                  alt={`Scene ${selectedSceneIdx + 1}`}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="p-6 text-center space-y-2">
                  <ImageIcon className="w-8 h-8 text-[#52525E] mx-auto" />
                  <p className="text-xs text-[#8E8E9B]">
                    Click <strong className="text-[#E59A3C]">Auto-Build Scenes</strong> or{' '}
                    <strong className="text-[#E59A3C]">Regenerate Visual</strong> to generate 2D cartoon art.
                  </p>
                </div>
              )}

              {/* Live Caption Overlay Preview */}
              {outputFormat === 'video' && burnSubtitles && selectedScene && (
                <div className="absolute inset-x-3 bottom-6 flex justify-center pointer-events-none">
                  <span className={`text-center text-sm sm:text-base leading-snug ${captionOverlayClass}`}>
                    {selectedScene.caption || selectedScene.text || 'Caption preview'}
                  </span>
                </div>
              )}

              {/* Scene Badge */}
              <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white">
                Scene {selectedSceneIdx + 1} · {selectedScene?.voice}
              </div>
              {selectedScene?.sfx_cue && selectedScene.sfx_cue !== 'none' && (
                <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-[#E59A3C]/90 text-[10px] font-semibold text-[#0B0B0E]">
                  SFX: {selectedScene.sfx_cue}
                </div>
              )}
            </div>

            {/* Scene Visual & Caption Quick Editor */}
            {selectedScene && (
              <div className="w-full max-w-md rounded-xl bg-[#13131A] border border-white/[0.08] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#A1A1AE]">Scene {selectedSceneIdx + 1} Caption (Hinglish / On-screen)</span>
                  <button
                    type="button"
                    onClick={handleRegenerateVisual}
                    disabled={isRegeneratingImage}
                    className="h-7 px-2.5 rounded-md bg-[#E59A3C]/15 hover:bg-[#E59A3C]/25 border border-[#E59A3C]/40 text-[11px] font-semibold text-[#F6BE6E] inline-flex items-center gap-1 disabled:opacity-50"
                  >
                    {isRegeneratingImage ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                    <span>Regenerate Visual</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={selectedScene.caption}
                  onChange={(e) => updateScene(selectedSceneIdx, { caption: e.target.value })}
                  placeholder="On-screen Hinglish caption..."
                  className="w-full h-8 px-2.5 rounded-md bg-[#0B0B0E] border border-white/[0.08] text-xs text-[#F4F4F6] focus:outline-none focus:border-[#E59A3C]"
                />
                <input
                  type="text"
                  value={selectedScene.visual_prompt}
                  onChange={(e) => updateScene(selectedSceneIdx, { visual_prompt: e.target.value })}
                  placeholder="Visual prompt for this scene..."
                  className="w-full h-8 px-2.5 rounded-md bg-[#0B0B0E] border border-white/[0.08] text-[11px] text-[#A1A1AE] focus:outline-none focus:border-[#E59A3C]"
                />
              </div>
            )}
          </div>

          {/* BOTTOM SCENE FILMSTRIP RAIL */}
          <div className="border-t border-white/[0.08] pt-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {scenes.map((sc, idx) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setSelectedSceneIdx(idx)}
                  className={`relative shrink-0 w-20 h-14 rounded-lg overflow-hidden border text-left p-1.5 flex flex-col justify-end transition-all ${
                    idx === selectedSceneIdx
                      ? 'border-[#E59A3C] ring-1 ring-[#E59A3C]'
                      : 'border-white/[0.1] opacity-75 hover:opacity-100'
                  } bg-[#15151E]`}
                >
                  {sc.image_url && (
                    <img
                      src={resolveSceneImageUrl(apiUrl, sc.image_url)}
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover opacity-70"
                    />
                  )}
                  <span className="relative z-10 text-[10px] font-mono font-semibold text-white bg-black/60 px-1 rounded w-fit">
                    #{idx + 1}
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={addScene}
                className="shrink-0 w-16 h-14 rounded-lg border border-dashed border-white/[0.2] hover:border-[#E59A3C] flex flex-col items-center justify-center text-[#8E8E9B] hover:text-[#E59A3C]"
              >
                <Plus className="w-4 h-4" />
                <span className="text-[10px]">Add</span>
              </button>
            </div>
          </div>
        </section>

        {/* RIGHT PANE: Studio Inspector (3 cols) */}
        <aside className="lg:col-span-3 border-l border-white/[0.08] bg-[#0E0E13] max-h-[calc(100vh-3.5rem)] overflow-y-auto p-4 space-y-5">
          {/* Team Passcode */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#D4D4DC] inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#E59A3C]" /> Team Passcode
            </label>
            <input
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter passcode (saved locally)"
              className="w-full h-9 px-3 rounded-lg bg-[#15151C] border border-white/[0.1] text-xs text-[#F4F4F6] focus:outline-none focus:border-[#E59A3C]"
            />
          </div>

          {/* Language & Voice Preview */}
          <div className="space-y-2.5 border-t border-white/[0.07] pt-4">
            <span className="text-xs font-semibold text-[#D4D4DC] inline-flex items-center gap-1.5">
              <Mic className="w-3.5 h-3.5 text-[#E59A3C]" /> Language &amp; Voice
            </span>
            <select
              value={targetLang}
              onChange={(e) => handleTargetLangChange(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg bg-[#15151C] border border-white/[0.1] text-xs text-[#F4F4F6]"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>{formatLanguageLabel(l)}</option>
              ))}
            </select>
            <div className="flex gap-2">
              <select
                value={voice}
                onChange={(e) => setVoice(e.target.value)}
                className="flex-1 h-9 px-2.5 rounded-lg bg-[#15151C] border border-white/[0.1] text-xs text-[#F4F4F6]"
              >
                {availableVoices.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={handlePreviewVoice}
                disabled={isPreviewingVoice}
                title="Preview voice"
                className="h-9 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs text-[#E59A3C] inline-flex items-center gap-1 shrink-0"
              >
                {isPreviewingVoice ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                <span>Test</span>
              </button>
            </div>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as ProcessingMode)}
              className="w-full h-8 px-2.5 rounded-lg bg-[#15151C] border border-white/[0.08] text-[11px] text-[#A1A1AE]"
            >
              {PROCESSING_MODES.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </div>

          {/* Tone & Style */}
          <div className="space-y-2.5 border-t border-white/[0.07] pt-4">
            <span className="text-xs font-semibold text-[#D4D4DC]">Tone &amp; Visual Style</span>
            <select
              value={reelTone}
              onChange={(e) => setReelTone(e.target.value as ReelTone)}
              className="w-full h-9 px-2.5 rounded-lg bg-[#15151C] border border-white/[0.1] text-xs text-[#F4F4F6]"
            >
              {REEL_TONES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
            <select
              value={visualStyle}
              onChange={(e) => setVisualStyle(e.target.value as VisualStyle)}
              className="w-full h-9 px-2.5 rounded-lg bg-[#15151C] border border-white/[0.1] text-xs text-[#F4F4F6]"
            >
              {VISUAL_STYLES.map((vs) => (
                <option key={vs} value={vs}>{vs}</option>
              ))}
            </select>
          </div>

          {/* Free Built-in BGM Library */}
          <div className="space-y-2.5 border-t border-white/[0.07] pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#D4D4DC] inline-flex items-center gap-1.5">
                <Music className="w-3.5 h-3.5 text-[#E59A3C]" /> Background Music
              </span>
              <span className="text-[11px] font-mono text-[#8E8E9B]">{bgmDb} dB</span>
            </div>
            <div className="space-y-1.5">
              {BGM_PRESETS.map((b) => (
                <div
                  key={b.id}
                  onClick={() => {
                    setBgmPreset(b.id);
                    setCustomBgmFile(null);
                  }}
                  className={`flex items-center justify-between px-2.5 py-2 rounded-lg border text-xs cursor-pointer ${
                    !customBgmFile && bgmPreset === b.id
                      ? 'bg-[#E59A3C]/15 border-[#E59A3C]/60 text-[#F4F4F6]'
                      : 'bg-[#15151C] border-white/[0.06] text-[#A1A1AE] hover:border-white/[0.15]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">{b.label}</div>
                    <div className="text-[10px] text-[#7F7F8D] truncate">{b.mood}</div>
                  </div>
                  {b.id !== 'none' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleBgmPreview(b.id);
                      }}
                      className="p-1.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-[#E59A3C] shrink-0"
                    >
                      {playingBgmId === b.id ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                    </button>
                  )}
                </div>
              ))}
            </div>
            <label className="flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg border border-dashed border-white/[0.18] hover:border-[#E59A3C] text-[11px] text-[#A1A1AE] cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[#E59A3C]" />
              <span className="truncate">{customBgmFile ? customBgmFile.name : 'Or upload custom MP3/WAV'}</span>
              <input
                type="file"
                accept=".mp3,.wav"
                className="sr-only"
                onChange={(e) => setCustomBgmFile(e.target.files?.[0] ?? null)}
              />
            </label>
            <div className="flex items-center gap-2">
              <Volume2 className="w-3.5 h-3.5 text-[#8E8E9B]" />
              <input
                type="range"
                min={-40}
                max={-5}
                value={bgmDb}
                onChange={(e) => setBgmDb(Number(e.target.value))}
                className="studio-slider flex-1"
              />
            </div>
          </div>

          {/* Captions & SFX */}
          <div className="space-y-2.5 border-t border-white/[0.07] pt-4">
            <span className="text-xs font-semibold text-[#D4D4DC]">Captions &amp; Meme SFX</span>
            <label className="flex items-center justify-between text-xs text-[#C9C9D3] cursor-pointer">
              <span>Burned-in captions</span>
              <input type="checkbox" checked={burnSubtitles} onChange={(e) => setBurnSubtitles(e.target.checked)} className="accent-[#E59A3C]" />
            </label>
            {burnSubtitles && (
              <div className="grid grid-cols-2 gap-1.5">
                {CAPTION_STYLES.map((cs) => (
                  <button
                    key={cs.value}
                    type="button"
                    onClick={() => setCaptionStyle(cs.value)}
                    className={`h-8 rounded-md text-[11px] font-medium border ${
                      captionStyle === cs.value
                        ? 'bg-[#E59A3C]/15 border-[#E59A3C]/60 text-[#F4F4F6]'
                        : 'bg-[#15151C] border-white/[0.08] text-[#A1A1AE]'
                    }`}
                  >
                    {cs.label}
                  </button>
                ))}
              </div>
            )}
            <label className="flex items-center justify-between text-xs text-[#C9C9D3] cursor-pointer pt-1">
              <span>Smart Meme SFX + Outro Laugh</span>
              <input
                type="checkbox"
                checked={enableSfx && toneDetail.allowsSfx}
                disabled={!toneDetail.allowsSfx}
                onChange={(e) => setEnableSfx(e.target.checked)}
                className="accent-[#E59A3C]"
              />
            </label>
          </div>
        </aside>
      </div>
    </div>
  );
}
