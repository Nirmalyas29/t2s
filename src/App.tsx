import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  AudioWaveform,
  BookOpen,
  Captions,
  Check,
  Clock,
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
  DEFAULT_REEL_TONE,
  DEFAULT_SOURCE_LANG,
  DEFAULT_TARGET_LANG,
  DEFAULT_VISUAL_STYLE,
  DEFAULT_VOICE,
  EMOTION_OPTIONS,
  INTENSITY_OPTIONS,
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
  SoundtrackCue,
  StoryboardScene,
  VisualStyle,
  VideoEngine,
} from './types/studio';
import {
  StudioApiError,
  buildOutputFilename,
  buildSrtFilename,
  clearApiUrlOverride,
  createAudioStoryJob,
  autoDraftScenes,
  draftStoryboard,
  extractQuotedDialogues,
  fetchJobStatus,
  generateAiScript,
  getBgmPreviewUrl,
  getDownloadUrl,
  getMixedAudioDownloadUrl,
  getSfxPreviewUrl,
  getSrtDownloadUrl,
  getVoiceDownloadUrl,
  loadSavedApiUrl,
  previewNarratorVoice,
  regenerateSceneVisual,
  renderStoryboardJob,
  resolveSceneImageUrl,
  saveApiUrlOverride,
} from './utils/api';
import { ServerSettingsBar } from './components/ServerSettingsBar';
import { FileDropzone } from './components/FileDropzone';

const POLL_INTERVAL_MS = 2500;
const PROJECTS_STORAGE_KEY = 'indic_studio_projects_v2';
const PASSCODE_STORAGE_KEY = 'indic_studio_passcode';
const BOOK_EXTENSIONS = ['.json', '.pdf', '.epub', '.txt'] as const;
const BGM_EXTENSIONS = ['.mp3', '.wav'] as const;

const BGM_IDS = new Set(BGM_PRESETS.map((b) => b.id));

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
      text: '[Rainy Kolkata evening] "अरे रुको! तुमने अभी क्या कहा? पूरा पैकेट तोड़ दिया?"',
      caption: 'Are ruko! Tumne abhi kya kaha? Pura packet tod diya?',
      voice,
      sfx_cue: 'none',
      visual_prompt:
        'Dramatic 2D Indian cartoon animatic scene on a rainy street, shocked character turning around, bold ink lines',
      image_file: '',
      image_url: '',
    },
    {
      id: 'sc_2',
      text: '[Close-up reaction] "हाँ भाई, लेकिन असली ट्विस्ट तो अभी बाकी है!"',
      caption: 'Haan bhai, lekin asli twist to abhi baaki hai!',
      voice,
      sfx_cue: 'none',
      visual_prompt:
        'Expressive close-up 2D Indian cartoon character smirking with a dramatic spotlight, comic reel animatic style',
      image_file: '',
      image_url: '',
    },
  ];
}

export default function App() {
  // Workspace Mode: Microdrama Studio vs Classic Book/TTS
  const [workspaceMode, setWorkspaceMode] = useState<'microdrama' | 'classic'>('microdrama');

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
  const [projectTitle, setProjectTitle] = useState<string>('Untitled Microdrama');
  const [showProjectsMenu, setShowProjectsMenu] = useState<boolean>(false);

  // Shared Studio Settings
  const [sourceLang, setSourceLang] = useState<string>(DEFAULT_SOURCE_LANG);
  const [targetLang, setTargetLang] = useState<string>(DEFAULT_TARGET_LANG);
  const [voice, setVoice] = useState<string>(DEFAULT_VOICE);
  const [mode, setMode] = useState<ProcessingMode>(DEFAULT_MODE);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('video');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(DEFAULT_ASPECT_RATIO);
  const [visualStyle, setVisualStyle] = useState<VisualStyle>(DEFAULT_VISUAL_STYLE);
  const [reelTone, setReelTone] = useState<ReelTone>(DEFAULT_REEL_TONE);
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>(DEFAULT_CAPTION_STYLE);
  const [enableSfx, setEnableSfx] = useState<boolean>(false);
  const [burnSubtitles, setBurnSubtitles] = useState<boolean>(true);
  const [quotesOnlySrt, setQuotesOnlySrt] = useState<boolean>(true);
  const [bgmPreset, setBgmPreset] = useState<string>('suspense_drama');
  const [customBgmFile, setCustomBgmFile] = useState<File | null>(null);
  const [bgmDb, setBgmDb] = useState<number>(DEFAULT_BGM_DB);
  const [previewLimit, setPreviewLimit] = useState<boolean>(false);

  // Timestamped Inbuilt Soundtracks & SFX Timeline
  const [soundtrackCues, setSoundtrackCues] = useState<SoundtrackCue[]>([]);

  // Microdrama Script & Storyboard State
  const [aiIdea, setAiIdea] = useState<string>('');
  const [aiNumScenes, setAiNumScenes] = useState<number | null>(null);
  const [aiDurationSec, setAiDurationSec] = useState<number | null>(null);
  const [enableLipsync, setEnableLipsync] = useState<boolean>(false);
  const [scriptText, setScriptText] = useState<string>('');
  const [draftId, setDraftId] = useState<string>('local');
  const [scenes, setScenes] = useState<StoryboardScene[]>(() => makeDefaultScenes(DEFAULT_VOICE));
  const [selectedSceneIdx, setSelectedSceneIdx] = useState<number>(0);

  // Classic Book / Text-to-Speech State
  const [classicBookFile, setClassicBookFile] = useState<File | null>(null);
  const [classicText, setClassicText] = useState<string>('');
  const [classicFormat, setClassicFormat] = useState<OutputFormat>('video');
  const [videoEngine, setVideoEngine] = useState<VideoEngine>('ffmpeg');

  // Async action states
  const [isDraftingScript, setIsDraftingScript] = useState<boolean>(false);
  const [isBuildingStoryboard, setIsBuildingStoryboard] = useState<boolean>(false);
  const [draftProgressText, setDraftProgressText] = useState<string>('');
  const [draftPlanSummary, setDraftPlanSummary] = useState<string>('');
  const [isRegeneratingImage, setIsRegeneratingImage] = useState<boolean>(false);
  const [isPreviewingVoice, setIsPreviewingVoice] = useState<boolean>(false);
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<boolean>(false);

  // Render / Export Job State
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [activeJob, setActiveJob] = useState<ActiveJobMeta | null>(null);
  const [jobStatus, setJobStatus] = useState<JobStatusResponse | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState<number>(0);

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
        const isTransient =
          !(err instanceof StudioApiError) ||
          err.isNetworkError ||
          (err.status !== undefined && err.status >= 500);
        if (isTransient && transientErrors < 4) {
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
      title: projectTitle.trim() || 'Untitled Microdrama',
      updatedAt: Date.now(),
      draftId,
      scriptText,
      scenes,
      soundtrackCues,
      targetLang,
      voice,
      reelTone,
      visualStyle,
      aspectRatio,
      captionStyle,
      outputFormat,
      bgmPreset,
      bgmDb,
      videoEngine,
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
    if (proj.soundtrackCues) setSoundtrackCues(proj.soundtrackCues);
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
    setVideoEngine(proj.videoEngine ?? 'ffmpeg');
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
      setToastError('Enter your Team Passcode near the top of the screen or in the Inspector.');
      return false;
    }
    return true;
  };

  // One-Click Auto-Draft: generates exact N scenes with duration, smart voice casting, and 2D visuals
  const handleAiDraftScript = async () => {
    setToastError(null);
    if (!aiIdea.trim()) {
      setToastError('Enter your microdrama idea or instructions first.');
      return;
    }
    if (!requirePasscode()) return;
    setIsDraftingScript(true);
    setDraftPlanSummary('');
    setDraftProgressText(aiNumScenes ? `Drafting ${aiNumScenes} scenes…` : 'Choosing scene count and duration…');
    try {
      const startRes = await autoDraftScenes(apiUrl, {
        idea: aiIdea.trim(),
        numScenes: aiNumScenes,
        durationSec: aiDurationSec,
        targetLang,
        reelTone,
        visualStyle,
        aspectRatio,
        enableSfx: enableSfx && toneDetail.allowsSfx,
        passcode,
      });

      const pollJobId = startRes.job_id;
      let done = false;
      let retries = 0;

      while (!done) {
        await new Promise((r) => window.setTimeout(r, 2200));
        try {
          const st = await fetchJobStatus(apiUrl, pollJobId);
          retries = 0;
          if (st.status === 'processing' && st.total > 0) {
            setDraftProgressText(`Generating scene ${st.current} / ${st.total}…`);
          }
          if (st.status === 'completed') {
            const expectedCount = aiNumScenes === null
              ? undefined
              : Math.max(2, Math.min(15, Math.floor(aiNumScenes)));
            const actualCount = st.scenes?.length ?? 0;
            if (expectedCount !== undefined && actualCount !== expectedCount) {
              throw new Error(
                `You requested ${expectedCount} scenes, but the backend returned ${actualCount}. Redeploy the latest backend main.py on Render and try again.`
              );
            }
            done = true;
            const plannedCount = st.plannedSceneCount ?? st.scenes?.length ?? st.total;
            const plannedSeconds = st.targetDurationSec;
            if (plannedCount > 0 && plannedSeconds) {
              setDraftPlanSummary(`Auto plan: ${plannedCount} scenes · about ${plannedSeconds}s`);
            }
            if (st.draftId) setDraftId(st.draftId);
            if (st.scriptText) setScriptText(st.scriptText);
            if (st.scenes && st.scenes.length > 0) {
              setScenes(st.scenes);
              setSelectedSceneIdx(0);
            }
            setMode('already_translated');
            setProjectTitle(aiIdea.trim().slice(0, 42));
          } else if (st.status === 'failed') {
            throw new Error(st.error || 'Auto-draft failed on server.');
          }
        } catch (pollErr) {
          retries += 1;
          if (retries >= 4 || !(pollErr instanceof StudioApiError && pollErr.isNetworkError)) {
            throw pollErr;
          }
        }
      }
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Failed to auto-draft scenes.');
    } finally {
      setIsDraftingScript(false);
      setDraftProgressText('');
    }
  };

  // Fixed Async Auto-Build Scenes (polls /api/status/{job_id} so Render never times out)
  const handleBuildStoryboard = async () => {
    setToastError(null);
    const sourceText = scriptText.trim() || scenes.map((s) => s.text).join('\n');
    if (!sourceText) {
      setToastError('Write scenes or draft a script first.');
      return;
    }
    if (!requirePasscode()) return;
    setIsBuildingStoryboard(true);
    setDraftProgressText('Starting storyboard job…');
    try {
      const startRes = await draftStoryboard(apiUrl, {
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

      const pollJobId = startRes.job_id;
      let done = false;
      let retries = 0;

      while (!done) {
        await new Promise((r) => window.setTimeout(r, 2200));
        try {
          const st = await fetchJobStatus(apiUrl, pollJobId);
          retries = 0;
          if (st.total > 0) {
            setDraftProgressText(`Building scene ${st.current} / ${st.total}…`);
          }
          if (st.status === 'completed') {
            done = true;
            if (st.draftId) setDraftId(st.draftId);
            if (st.scenes && st.scenes.length > 0) {
              setScenes(st.scenes);
              setSelectedSceneIdx(0);
            }
          } else if (st.status === 'failed') {
            throw new Error(st.error || 'Storyboard generation failed on server.');
          }
        } catch (pollErr) {
          retries += 1;
          if (retries >= 4 || !(pollErr instanceof StudioApiError && pollErr.isNetworkError)) {
            throw pollErr;
          }
        }
      }
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Failed to build storyboard.');
    } finally {
      setIsBuildingStoryboard(false);
      setDraftProgressText('');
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

  const handleToggleTrackPreview = (trackId: string, kind: 'bgm' | 'sfx') => {
    if (!audioPreviewRef.current) return;
    const key = `${kind}:${trackId}`;
    if (playingTrackId === key) {
      audioPreviewRef.current.pause();
      setPlayingTrackId(null);
      return;
    }
    audioPreviewRef.current.src =
      kind === 'bgm' ? getBgmPreviewUrl(apiUrl, trackId) : getSfxPreviewUrl(apiUrl, trackId);
    audioPreviewRef.current.play().catch(() => {});
    setPlayingTrackId(key);
  };

  // Microdrama Export
  const handleExportMicrodrama = async () => {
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
        soundtrackCues,
        quotesOnlySrt,
        enableLipsync,
        videoEngine,
        passcode,
      });
      setJobStatus({ status: 'queued', current: 0, total: scenes.length });
      setActiveJob({
        jobId: job_id,
        apiBaseUrl: apiUrl,
        bookName: `${projectTitle}.txt`,
        bgmName: customBgmFile ? customBgmFile.name : bgmPreset,
        sourceLang,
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

  // Classic Book / Text-to-Speech Export
  const handleExportClassic = async (e: FormEvent) => {
    e.preventDefault();
    setToastError(null);
    setExportError(null);
    if (!classicBookFile && !classicText.trim()) {
      setToastError('Upload a book/script file or paste text first.');
      return;
    }
    if (!requirePasscode()) return;

    stopPolling();
    setIsExporting(true);
    setActiveJob(null);
    setJobStatus(null);
    try {
      const { job_id } = await createAudioStoryJob(apiUrl, {
        book: classicBookFile,
        scriptText: classicBookFile ? '' : classicText.trim(),
        bgm: customBgmFile,
        bgmPreset: customBgmFile ? 'none' : bgmPreset,
        sourceLang,
        targetLang,
        voice,
        mode,
        bgmDb,
        preview: previewLimit,
        outputFormat: classicFormat,
        visualStyle,
        reelTone,
        enableSfx: enableSfx && toneDetail.allowsSfx,
        burnSubtitles,
        aspectRatio,
        captionStyle,
        soundtrackCues,
        quotesOnlySrt,
        videoEngine,
        passcode,
      });
      setJobStatus({ status: 'queued', current: 0, total: 0 });
      setActiveJob({
        jobId: job_id,
        apiBaseUrl: apiUrl,
        bookName: classicBookFile ? classicBookFile.name : `${projectTitle}.txt`,
        bgmName: customBgmFile ? customBgmFile.name : bgmPreset,
        sourceLang,
        targetLang,
        voice,
        mode,
        bgmDb,
        preview: previewLimit,
        outputFormat: classicFormat,
        visualStyle,
        reelTone,
        aspectRatio,
        captionStyle,
        startedAt: Date.now(),
      });
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Classic job failed to start.');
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
      text: '[Scene action] "Write character dialogue in quotes here..."',
      caption: 'Write character dialogue in quotes here...',
      voice,
      sfx_cue: 'none',
      visual_prompt: '2D Indian cartoon animatic scene, expressive character reaction',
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

  // Timestamped Soundtrack Cue CRUD
  const addSoundtrackCue = () => {
    setSoundtrackCues((prev) => [
      ...prev,
      {
        id: `cue_${Date.now()}`,
        start: '00:05',
        end: '',
        track: 'what_meme',
        kind: 'sfx',
        volume_db: -4,
      },
    ]);
  };

  const updateSoundtrackCue = (id: string, patch: Partial<SoundtrackCue>) => {
    setSoundtrackCues((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const next = { ...c, ...patch };
        if (patch.track) {
          next.kind = BGM_IDS.has(patch.track) ? 'bgm' : 'sfx';
          next.volume_db = next.kind === 'bgm' ? -20 : -4;
        }
        return next;
      })
    );
  };

  const removeSoundtrackCue = (id: string) => {
    setSoundtrackCues((prev) => prev.filter((c) => c.id !== id));
  };

  const captionOverlayClass =
    captionStyle === 'white_box'
      ? 'bg-[#121218]/90 text-white px-3 py-1.5 rounded-md font-bold'
      : captionStyle === 'neon_cyan'
        ? 'text-[#00FFFF] font-extrabold drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]'
        : captionStyle === 'minimal_clean'
          ? 'text-white font-semibold drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]'
          : 'text-[#FFEE00] font-extrabold drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]';

  // Live preview text obeying the "" dialogue-only SRT rule
  const liveCanvasCaption = useMemo(() => {
    if (!selectedScene) return '';
    if (!quotesOnlySrt) return selectedScene.caption || selectedScene.text;
    const fromCap = extractQuotedDialogues(selectedScene.caption);
    if (fromCap) return fromCap;
    const fromText = extractQuotedDialogues(selectedScene.text);
    if (fromText) return selectedScene.caption || fromText;
    return '';
  }, [selectedScene, quotesOnlySrt]);

  const downloadUrl = activeJob ? getDownloadUrl(activeJob.apiBaseUrl, activeJob.jobId) : '';
  const mixedAudioUrl = activeJob ? getMixedAudioDownloadUrl(activeJob.apiBaseUrl, activeJob.jobId) : '';
  const voiceAudioUrl = activeJob ? getVoiceDownloadUrl(activeJob.apiBaseUrl, activeJob.jobId) : '';
  const srtUrl = activeJob ? getSrtDownloadUrl(activeJob.apiBaseUrl, activeJob.jobId) : '';
  const isRenderRunning =
    isExporting ||
    (activeJob !== null && !exportError && jobStatus?.status !== 'completed' && jobStatus?.status !== 'failed');

  useEffect(() => {
    if (!activeJob || !isRenderRunning) return;
    const update = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - activeJob.startedAt) / 1000)));
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [activeJob, isRenderRunning]);

  const fmtTime = (sec: number) => {
    const s = Math.max(0, Math.round(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  };

  // Shared Render Result Card (Video + Voiceover MP3 + Mixed Audio MP3 + Dialogue-only SRT)
  const renderOutputBanner = (isRenderRunning || activeJob || exportError) && (
    <div className="rounded-xl bg-[#14141B] border border-[#E59A3C]/45 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[#F4F4F6]">
          {jobStatus?.status === 'completed'
            ? `Export Ready — Completed in ${fmtTime(elapsedSec)}`
            : exportError
              ? 'Export Error'
              : `Rendering: ${jobStatus?.status ?? 'queued'} (${jobStatus?.current ?? 0}/${jobStatus?.total ?? scenes.length}) · Elapsed ${fmtTime(elapsedSec)}${jobStatus?.etaSeconds !== undefined ? ` · ETA ~${fmtTime(jobStatus.etaSeconds)}` : ''}`}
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
      {jobStatus?.videoWarnings?.map((warning, index) => (
        <p key={`${index}-${warning}`} className="text-xs text-amber-200">{warning}</p>
      ))}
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

          {/* Voiceover Audio Player right beneath the video */}
          {activeJob.outputFormat === 'video' && jobStatus.hasVoice && (
            <div className="rounded-lg bg-[#0D0D12] border border-white/[0.08] p-2.5 space-y-1.5">
              <span className="text-[11px] font-medium text-[#E59A3C] inline-flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5" /> Generated Voiceover Track (.mp3)
              </span>
              <audio controls src={voiceAudioUrl} className="w-full h-9" />
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <a
              href={downloadUrl}
              download={buildOutputFilename(
                activeJob.bookName,
                activeJob.targetLang,
                activeJob.voice,
                activeJob.outputFormat
              )}
              className="h-9 px-3.5 rounded-lg bg-[#E59A3C] text-[#0B0B0E] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              {activeJob.outputFormat === 'video' ? 'Animatic Video (.mp4)' : 'Audio Story (.mp3)'}
            </a>

            {jobStatus.hasVoice && (
              <a
                href={voiceAudioUrl}
                download={`Voiceover_${activeJob.jobId}.mp3`}
                className="h-9 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-[#F4F4F6] inline-flex items-center gap-1.5"
              >
                <Mic className="w-3.5 h-3.5 text-[#E59A3C]" /> Voice (.mp3)
              </a>
            )}

            {activeJob.outputFormat === 'video' && jobStatus.hasAudio && (
              <a
                href={mixedAudioUrl}
                download={`MixedAudio_${activeJob.jobId}.mp3`}
                className="h-9 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-[#F4F4F6] inline-flex items-center gap-1.5"
              >
                <Headphones className="w-3.5 h-3.5 text-[#E59A3C]" /> Mixed Audio (.mp3)
              </a>
            )}

            {jobStatus.hasSrt && (
              <a
                href={srtUrl}
                download={buildSrtFilename(activeJob.bookName, activeJob.targetLang)}
                className="h-9 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-[#F4F4F6] inline-flex items-center gap-1.5"
              >
                <Captions className="w-3.5 h-3.5 text-[#E59A3C]" /> Dialogues (.srt)
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );

  // Shared Timestamped Soundtrack & SFX Panel
  const soundtrackTimelinePanel = (
    <div className="space-y-2.5 border-t border-white/[0.07] pt-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[#D4D4DC] inline-flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-[#E59A3C]" /> Soundtrack Timestamps
        </span>
        <button
          type="button"
          onClick={addSoundtrackCue}
          className="h-6 px-2 rounded bg-white/[0.07] hover:bg-white/[0.14] text-[11px] text-[#E59A3C] inline-flex items-center gap-1"
        >
          <Plus className="w-3 h-3" /> Add Cue
        </button>
      </div>
      <p className="text-[10px] text-[#7F7F8D]">
        Schedule inbuilt soundtracks (BGM range) or meme SFX at exact MM:SS timestamps.
      </p>
      <div className="space-y-2">
        {soundtrackCues.map((cue) => {
          const previewKey = `${cue.kind}:${cue.track}`;
          return (
            <div key={cue.id} className="rounded-lg bg-[#15151C] border border-white/[0.08] p-2 space-y-1.5">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={cue.start}
                  onChange={(e) => updateSoundtrackCue(cue.id, { start: e.target.value })}
                  placeholder="00:00"
                  aria-label="Start timestamp"
                  className="w-16 h-7 px-2 rounded bg-[#0C0C10] border border-white/[0.1] text-[11px] font-mono text-[#F4F4F6]"
                />
                <span className="text-[10px] text-[#7F7F8D]">to</span>
                <input
                  type="text"
                  value={cue.end}
                  onChange={(e) => updateSoundtrackCue(cue.id, { end: e.target.value })}
                  placeholder={cue.kind === 'bgm' ? '00:15' : 'auto'}
                  disabled={cue.kind === 'sfx'}
                  aria-label="End timestamp"
                  className="w-16 h-7 px-2 rounded bg-[#0C0C10] border border-white/[0.1] text-[11px] font-mono text-[#F4F4F6] disabled:opacity-40"
                />
                <button
                  type="button"
                  onClick={() => handleToggleTrackPreview(cue.track, cue.kind)}
                  title="Preview track"
                  className="h-7 px-2 rounded bg-white/[0.06] hover:bg-white/[0.14] text-[#E59A3C]"
                >
                  {playingTrackId === previewKey ? (
                    <Square className="w-3 h-3 fill-current" />
                  ) : (
                    <Play className="w-3 h-3 fill-current" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => removeSoundtrackCue(cue.id)}
                  title="Remove cue"
                  className="ml-auto p-1 text-[#8E8E9B] hover:text-[#F87171]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <select
                  value={cue.track}
                  onChange={(e) => updateSoundtrackCue(cue.id, { track: e.target.value })}
                  className="flex-1 h-7 px-2 rounded bg-[#0C0C10] border border-white/[0.1] text-[11px] text-[#D4D4DC]"
                >
                  <optgroup label="Inbuilt Soundtracks (BGM)">
                    {BGM_PRESETS.filter((b) => b.id !== 'none').map((b) => (
                      <option key={b.id} value={b.id}>
                        BGM: {b.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Inbuilt Meme & Drama SFX">
                    {SFX_OPTIONS.filter((s) => s.value !== 'none').map((s) => (
                      <option key={s.value} value={s.value}>
                        SFX: {s.label}
                      </option>
                    ))}
                  </optgroup>
                </select>
                <input
                  type="number"
                  min={-35}
                  max={6}
                  value={cue.volume_db}
                  onChange={(e) => updateSoundtrackCue(cue.id, { volume_db: Number(e.target.value) })}
                  title="Volume (dB)"
                  className="w-14 h-7 px-1.5 rounded bg-[#0C0C10] border border-white/[0.1] text-[11px] font-mono text-[#A1A1AE]"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0B0B0E] text-[#F4F4F6] flex flex-col">
      <audio ref={audioPreviewRef} onEnded={() => setPlayingTrackId(null)} className="hidden" />

      {/* TOP STUDIO BAR */}
      <header className="min-h-14 h-auto border-b border-white/[0.08] bg-[#111116] px-3 sm:px-4 py-2 lg:h-14 lg:py-0 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 lg:gap-3 sticky top-0 z-30">
        <div className="flex w-full lg:w-auto flex-wrap lg:flex-nowrap items-center gap-2 lg:gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#F6BE6E] to-[#E59A3C] flex items-center justify-center shrink-0">
            <AudioWaveform className="w-4 h-4 text-[#0B0B0E]" />
          </div>
          <input
            type="text"
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            aria-label="Project title"
            className="bg-transparent text-sm font-semibold text-[#F4F4F6] focus:outline-none focus:bg-white/[0.05] px-2 py-1 rounded-md w-28 sm:w-36 lg:w-48 truncate"
          />

          {/* Workspace Mode Switcher: Microdrama Studio vs Classic Book/TTS */}
          <div className="inline-flex w-full lg:w-auto p-0.5 rounded-lg bg-[#0B0B0E] border border-white/[0.1]">
            <button
              type="button"
              onClick={() => setWorkspaceMode('microdrama')}
              className={`flex-1 lg:flex-none h-8 lg:h-7 px-2 lg:px-2.5 rounded-md text-[11px] lg:text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                workspaceMode === 'microdrama' ? 'bg-[#E59A3C] text-[#0B0B0E]' : 'text-[#A1A1AE] hover:text-white'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span className="sm:hidden">Studio</span>
              <span className="hidden sm:inline">Microdrama Studio</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceMode('classic')}
              className={`flex-1 lg:flex-none h-8 lg:h-7 px-2 lg:px-2.5 rounded-md text-[11px] lg:text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                workspaceMode === 'classic' ? 'bg-[#E59A3C] text-[#0B0B0E]' : 'text-[#A1A1AE] hover:text-white'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="sm:hidden">Classic</span>
              <span className="hidden sm:inline">Classic Book / TTS</span>
            </button>
          </div>

          <div className="relative hidden xl:block">
            <button
              type="button"
              onClick={() => setShowProjectsMenu((v) => !v)}
              className="h-8 px-2.5 rounded-md bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-[#C9C9D3] inline-flex items-center gap-1.5"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#E59A3C]" />
              <span>Projects ({projects.length})</span>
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

        {/* Right Actions */}
        <div className="flex w-full lg:w-auto items-center justify-between lg:justify-end gap-2 shrink-0">
          {workspaceMode === 'microdrama' && (
            <div className="hidden xl:inline-flex p-0.5 rounded-lg bg-[#0B0B0E] border border-white/[0.08]">
              {ASPECT_RATIOS.map((ar) => (
                <button
                  key={ar.value}
                  type="button"
                  onClick={() => setAspectRatio(ar.value)}
                  className={`h-7 px-2 rounded-md text-xs font-mono ${
                    aspectRatio === ar.value ? 'bg-white/[0.12] text-[#F4F4F6]' : 'text-[#8E8E9B]'
                  }`}
                >
                  {ar.value}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => setIsServerSettingsOpen((v) => !v)}
            aria-label="Server settings"
            className="h-8 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-[#C9C9D3] inline-flex items-center gap-1.5"
          >
            <Settings2 className="w-3.5 h-3.5 text-[#E59A3C]" />
            <span className="hidden sm:inline">Server</span>
          </button>
          {workspaceMode === 'microdrama' && (
            <button
              type="button"
              onClick={handleExportMicrodrama}
              disabled={isRenderRunning}
              className="flex-1 lg:flex-none h-8 px-3 sm:px-4 rounded-lg bg-[#E59A3C] hover:bg-[#EEAA54] text-[#0B0B0E] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {isRenderRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span className="sm:hidden">{isRenderRunning ? 'Rendering…' : 'Export'}</span>
              <span className="hidden sm:inline">{isRenderRunning ? 'Rendering…' : 'Export Animatic + Voice'}</span>
            </button>
          )}
        </div>
      </header>

      {isServerSettingsOpen && (
        <div className="px-3 sm:px-4 py-3 border-b border-white/[0.08] bg-[#0F0F14]">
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

      {workspaceMode === 'microdrama' && (
        <div className="lg:hidden px-3 pt-3">
          <div className="flex items-center gap-3 rounded-lg border border-white/[0.08] bg-[#141418] px-3 py-2">
            <label htmlFor="mobile-team-passcode" className="shrink-0 text-xs font-semibold text-[#D4D4DC]">
              Team Passcode
            </label>
            <input
              id="mobile-team-passcode"
              type="password"
              autoComplete="current-password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter passcode"
              className="min-w-0 flex-1 h-9 px-3 rounded-lg bg-[#0B0B0E] border border-white/[0.1] text-xs text-[#F4F4F6] placeholder:text-[#636370] focus:outline-none focus:border-[#E59A3C]"
            />
          </div>
        </div>
      )}

      {toastError && (
        <div className="mx-4 mt-3 px-4 py-2.5 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/40 text-xs text-[#FCA5A5] flex items-center justify-between">
          <span>{toastError}</span>
          <button type="button" onClick={() => setToastError(null)} className="font-semibold ml-4">
            Dismiss
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODE 1: MICRODRAMA STUDIO (3-PANE FLIKI-STYLE ANIMATIC WORKSPACE)     */}
      {/* ===================================================================== */}
      {workspaceMode === 'microdrama' ? (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-0 min-h-0 min-w-0">
          {/* LEFT PANE: AI Idea-to-Script & Scene Cards (4 cols) */}
          <section className="min-w-0 lg:col-span-4 lg:border-r border-white/[0.08] bg-[#0E0E13] flex flex-col lg:max-h-[calc(100vh-3.5rem)] lg:overflow-y-auto p-3 sm:p-4 space-y-4">
            <div className="rounded-xl bg-[#15151C] border border-white/[0.08] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-semibold text-[#F4F4F6] inline-flex items-center gap-1.5">
                  <Wand2 className="w-3.5 h-3.5 text-[#E59A3C]" /> Auto-Draft Director
                </span>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1 text-[10px] text-[#858592]">
                    Scenes
                    <input
                      type="number"
                      min={2}
                      max={15}
                      step={1}
                      value={aiNumScenes ?? ''}
                      onChange={(e) => setAiNumScenes(e.target.value ? Number(e.target.value) : null)}
                      aria-label="Number of scenes"
                      placeholder="Auto"
                      title="Scene count (2–15); leave blank for Auto"
                      className="w-[3.7rem] bg-[#0E0E13] border border-white/[0.1] rounded px-1.5 py-0.5 text-[11px] text-[#D4D4DC] placeholder:text-[#858592]"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-[10px] text-[#858592]">
                    Sec
                    <input
                      type="number"
                      min={15}
                      max={300}
                      step={1}
                      value={aiDurationSec ?? ''}
                      onChange={(e) => setAiDurationSec(e.target.value ? Number(e.target.value) : null)}
                      aria-label="Total duration in seconds"
                      placeholder="Auto"
                      title="Reel duration in seconds (15–300); leave blank for Auto"
                      className="w-[3.7rem] bg-[#0E0E13] border border-white/[0.1] rounded px-1.5 py-0.5 text-[11px] text-[#D4D4DC] placeholder:text-[#858592]"
                    />
                  </label>
                </div>
              </div>
              <p className="text-[10px] text-[#858592]">
                Blank fields auto-fill from your brief (for example, “5 scenes” or “45 sec reel”). Scene timing follows the generated speech.
              </p>
              {draftPlanSummary && (
                <p className="text-[10px] text-[#E5A74F]">{draftPlanSummary}</p>
              )}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={aiIdea}
                  onChange={(e) => setAiIdea(e.target.value)}
                  placeholder="e.g. Suspense microdrama twist in a Kolkata metro..."
                  className="flex-1 h-9 px-3 rounded-lg bg-[#0E0E13] border border-white/[0.1] text-xs text-[#F4F4F6] placeholder:text-[#636370] focus:outline-none focus:border-[#E59A3C]"
                />
                <button
                  type="button"
                  onClick={handleAiDraftScript}
                  disabled={isDraftingScript}
                  className="h-9 px-3 rounded-lg bg-[#E59A3C] hover:bg-[#EEAA54] text-[#0B0B0E] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                >
                  {isDraftingScript ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>{isDraftingScript ? (draftProgressText || 'Drafting…') : 'Auto-Draft'}</span>
                </button>
              </div>
              <textarea
                rows={3}
                value={scriptText}
                onChange={(e) => setScriptText(e.target.value)}
                placeholder='Write scenes here. Put spoken dialogues inside "..." so ONLY dialogues appear in SRT.'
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
                  <span>Fast Preview (4 scenes)</span>
                </label>
                <button
                  type="button"
                  onClick={handleBuildStoryboard}
                  disabled={isBuildingStoryboard}
                  className="h-8 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-xs font-semibold text-[#F4F4F6] inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isBuildingStoryboard ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Layers className="w-3.5 h-3.5 text-[#E59A3C]" />
                  )}
                  <span>{isBuildingStoryboard ? draftProgressText || 'Building…' : 'Auto-Build Scenes'}</span>
                </button>
              </div>
            </div>

            {/* Scene Cards */}
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#8E8E9B]">
                Microdrama Scenes ({scenes.length})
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
                      active
                        ? 'bg-[#181822] border-[#E59A3C]/70'
                        : 'bg-[#13131A] border-white/[0.07] hover:border-white/[0.16]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono font-semibold text-[#E59A3C]">SCENE {idx + 1}</span>
                        <input
                          type="number"
                          min={2}
                          max={30}
                          step={0.5}
                          value={sc.duration_sec ?? ''}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => updateScene(idx, {
                            duration_sec: e.target.value ? Number(e.target.value) : undefined,
                            auto_timing: !e.target.value,
                          })}
                          placeholder="auto"
                          title="Scene duration (seconds)"
                          className="w-14 h-5 px-1.5 rounded bg-[#0D0D12] border border-white/[0.1] text-[10px] font-mono text-[#A1A1AE]"
                        />
                        <span className="text-[10px] text-[#7F7F8D]">sec</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveScene(idx, -1);
                          }}
                          className="p-1 text-[#8E8E9B] hover:text-white"
                          title="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveScene(idx, 1);
                          }}
                          className="p-1 text-[#8E8E9B] hover:text-white"
                          title="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            duplicateScene(idx);
                          }}
                          className="p-1 text-[#8E8E9B] hover:text-white"
                          title="Duplicate"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteScene(idx);
                          }}
                          className="p-1 text-[#8E8E9B] hover:text-[#F87171]"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      value={sc.text}
                      onChange={(e) => updateScene(idx, { text: e.target.value })}
                      placeholder='[Action] "Spoken dialogue inside quotes..."'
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
                          <option key={v} value={v}>
                            Voice: {v}
                          </option>
                        ))}
                      </select>
                      <select
                        value={sc.sfx_cue}
                        onChange={(e) => updateScene(idx, { sfx_cue: e.target.value })}
                        aria-label="Scene SFX"
                        className="h-8 px-2 rounded-md bg-[#0D0D12] border border-white/[0.08] text-[11px] text-[#D4D4DC]"
                      >
                        {SFX_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={sc.emotion ?? ''}
                        onChange={(e) => updateScene(idx, { emotion: e.target.value || undefined })}
                        aria-label="Scene emotion"
                        className="h-8 px-2 rounded-md bg-[#0D0D12] border border-white/[0.08] text-[11px] text-[#D4D4DC]"
                      >
                        <option value="">Emotion: Auto</option>
                        {EMOTION_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            Emotion: {opt.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={sc.intensity ?? 2}
                        onChange={(e) => updateScene(idx, { intensity: Number(e.target.value) })}
                        disabled={!sc.emotion || sc.emotion === 'neutral'}
                        aria-label="Emotion intensity"
                        className="h-8 px-2 rounded-md bg-[#0D0D12] border border-white/[0.08] text-[11px] text-[#D4D4DC] disabled:opacity-40"
                      >
                        {INTENSITY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            Intensity: {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* CENTER PANE: Live Animatic Canvas + Filmstrip Rail + Render Output (5 cols) */}
          <section className="min-w-0 lg:col-span-5 bg-[#0B0B0E] flex flex-col justify-between p-3 sm:p-5 space-y-3 sm:space-y-4 lg:max-h-[calc(100vh-3.5rem)] lg:overflow-y-auto">
            {renderOutputBanner}

            {/* Live Animatic Preview Canvas */}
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
                      <strong className="text-[#E59A3C]">Regenerate Visual</strong> to create animatic frames.
                    </p>
                  </div>
                )}

                {/* Live Dialogue-Only Caption Overlay */}
                {outputFormat === 'video' && burnSubtitles && liveCanvasCaption && (
                  <div className="absolute inset-x-3 bottom-6 flex justify-center pointer-events-none">
                    <span className={`text-center text-sm sm:text-base leading-snug ${captionOverlayClass}`}>
                      {liveCanvasCaption}
                    </span>
                  </div>
                )}

                <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white">
                  Scene {selectedSceneIdx + 1} · {selectedScene?.voice}{selectedScene?.emotion && selectedScene.emotion !== 'neutral' ? ` · ${selectedScene.emotion}` : ''}
                </div>
                {selectedScene?.sfx_cue && selectedScene.sfx_cue !== 'none' && (
                  <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-[#E59A3C]/90 text-[10px] font-semibold text-[#0B0B0E]">
                    SFX: {selectedScene.sfx_cue}
                  </div>
                )}
              </div>

              {/* Scene Visual & Dialogue Caption Quick Editor */}
              {selectedScene && (
                <div className="w-full max-w-md rounded-xl bg-[#13131A] border border-white/[0.08] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#A1A1AE]">
                      Scene {selectedSceneIdx + 1} Subtitle (only &quot;...&quot; dialogues go to SRT)
                    </span>
                    <button
                      type="button"
                      onClick={handleRegenerateVisual}
                      disabled={isRegeneratingImage}
                      className="h-7 px-2.5 rounded-md bg-[#E59A3C]/15 hover:bg-[#E59A3C]/25 border border-[#E59A3C]/40 text-[11px] font-semibold text-[#F6BE6E] inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      {isRegeneratingImage ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3 h-3" />
                      )}
                      <span>Regenerate Visual</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={selectedScene.caption}
                    onChange={(e) => updateScene(selectedSceneIdx, { caption: e.target.value })}
                    placeholder='On-screen dialogue caption (leave blank if no "..." dialogue)...'
                    className="w-full h-8 px-2.5 rounded-md bg-[#0B0B0E] border border-white/[0.08] text-xs text-[#F4F4F6] focus:outline-none focus:border-[#E59A3C]"
                  />
                  <input
                    type="text"
                    value={selectedScene.visual_prompt}
                    onChange={(e) => updateScene(selectedSceneIdx, { visual_prompt: e.target.value })}
                    placeholder="Animatic visual prompt for this scene..."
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
          <aside className="min-w-0 lg:col-span-3 border-t lg:border-t-0 lg:border-l border-white/[0.08] bg-[#0E0E13] lg:max-h-[calc(100vh-3.5rem)] lg:overflow-y-auto p-3 sm:p-4 space-y-5">
            {/* Team Passcode */}
            <div className="hidden lg:block space-y-1.5">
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
                  <option key={l.code} value={l.code}>
                    {formatLanguageLabel(l)}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <select
                  value={voice}
                  onChange={(e) => setVoice(e.target.value)}
                  className="flex-1 h-9 px-2.5 rounded-lg bg-[#15151C] border border-white/[0.1] text-xs text-[#F4F4F6]"
                >
                  {availableVoices.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handlePreviewVoice}
                  disabled={isPreviewingVoice}
                  title="Preview voice"
                  className="h-9 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs text-[#E59A3C] inline-flex items-center gap-1 shrink-0"
                >
                  {isPreviewingVoice ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                  <span>Test</span>
                </button>
              </div>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as ProcessingMode)}
                className="w-full h-8 px-2.5 rounded-lg bg-[#15151C] border border-white/[0.08] text-[11px] text-[#A1A1AE]"
              >
                {PROCESSING_MODES.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Tone & Visual Style */}
            <div className="space-y-2.5 border-t border-white/[0.07] pt-4">
              <span className="text-xs font-semibold text-[#D4D4DC]">Tone &amp; Animatic Style</span>
              <select
                value={reelTone}
                onChange={(e) => setReelTone(e.target.value as ReelTone)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#15151C] border border-white/[0.1] text-xs text-[#F4F4F6]"
              >
                {REEL_TONES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <select
                value={visualStyle}
                onChange={(e) => setVisualStyle(e.target.value as VisualStyle)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#15151C] border border-white/[0.1] text-xs text-[#F4F4F6]"
              >
                {VISUAL_STYLES.map((vs) => (
                  <option key={vs} value={vs}>
                    {vs}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2 border-t border-white/[0.07] pt-4">
              <label className="block text-xs font-semibold text-[#D4D4DC]" htmlFor="microdrama-video-engine">
                Video Renderer
              </label>
              <select
                id="microdrama-video-engine"
                value={videoEngine}
                onChange={(e) => setVideoEngine(e.target.value as VideoEngine)}
                disabled={isRenderRunning}
                className="w-full h-9 px-2.5 rounded-lg bg-[#15151C] border border-white/[0.08] text-xs text-[#F4F4F6] disabled:opacity-50"
              >
                <option value="ffmpeg">FFmpeg motion (included)</option>
                <option value="gemini_omni">Gemini Omni AI video (paid)</option>
              </select>
              {videoEngine === 'gemini_omni' && (
                <p className="text-[10px] leading-relaxed text-[#A1A1AE]">
                  Requires paid Gemini video access; generates one 6-second clip per scene. Failed scenes fall back to FFmpeg motion.
                </p>
              )}
            </div>

            {/* Timestamped Soundtracks & SFX */}
            {soundtrackTimelinePanel}

            {/* Base Background Music Bed */}
            <div className="space-y-2.5 border-t border-white/[0.07] pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#D4D4DC] inline-flex items-center gap-1.5">
                  <Music className="w-3.5 h-3.5 text-[#E59A3C]" /> Base BGM Track
                </span>
                <span className="text-[11px] font-mono text-[#8E8E9B]">{bgmDb} dB</span>
              </div>
              <select
                value={customBgmFile ? 'custom' : bgmPreset}
                onChange={(e) => {
                  if (e.target.value !== 'custom') {
                    setCustomBgmFile(null);
                    setBgmPreset(e.target.value);
                  }
                }}
                className="w-full h-9 px-2.5 rounded-lg bg-[#15151C] border border-white/[0.1] text-xs text-[#F4F4F6]"
              >
                {BGM_PRESETS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label} — {b.mood}
                  </option>
                ))}
                {customBgmFile && <option value="custom">Custom: {customBgmFile.name}</option>}
              </select>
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

            {/* Captions & Dialogue-Only SRT */}
            <div className="space-y-2.5 border-t border-white/[0.07] pt-4">
              <span className="text-xs font-semibold text-[#D4D4DC]">Subtitles (SRT) &amp; SFX</span>
              <label className="flex items-center justify-between text-xs text-[#C9C9D3] cursor-pointer">
                <span>SRT shows dialogues in &quot;&quot; only</span>
                <input
                  type="checkbox"
                  checked={quotesOnlySrt}
                  onChange={(e) => setQuotesOnlySrt(e.target.checked)}
                  className="accent-[#E59A3C]"
                />
              </label>
              <label className="flex items-center justify-between text-xs text-[#C9C9D3] cursor-pointer">
                <span>Burned-in captions</span>
                <input
                  type="checkbox"
                  checked={burnSubtitles}
                  onChange={(e) => setBurnSubtitles(e.target.checked)}
                  className="accent-[#E59A3C]"
                />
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
      ) : (
        /* =================================================================== */
        /* MODE 2: CLASSIC BOOK / TEXT-TO-SPEECH (PICTURE + VOICE + AUDIO)     */
        /* =================================================================== */
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-7 space-y-6">
          <div>
            <h1 className="text-2xl font-semibold text-[#F4F4F6]">
              Classic Text-to-Speech, Picture &amp; Voice Generator
            </h1>
            <p className="text-sm text-[#A1A1AE] mt-1">
              Upload a book/script (.json, .pdf, .epub, .txt) or paste text to generate an Audio Story (.mp3) or
              Picture + Voice Video (.mp4) with timestamped soundtracks and &quot;&quot; dialogue-only SRT.
            </p>
          </div>

          {renderOutputBanner}

          <form onSubmit={handleExportClassic} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-[#141418] border border-white/[0.08] rounded-xl p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FileDropzone
                  id="classic-book-input"
                  label="Book / Script File"
                  kind="book"
                  accept=".json,.pdf,.epub,.txt"
                  allowedExtensions={BOOK_EXTENSIONS}
                  formatHint=".json, .pdf, .epub, .txt"
                  file={classicBookFile}
                  onFileSelect={setClassicBookFile}
                  disabled={isRenderRunning}
                />
                <FileDropzone
                  id="classic-bgm-input"
                  label="Custom BGM (Optional)"
                  kind="bgm"
                  accept=".mp3,.wav"
                  allowedExtensions={BGM_EXTENSIONS}
                  formatHint=".mp3, .wav"
                  file={customBgmFile}
                  onFileSelect={setCustomBgmFile}
                  disabled={isRenderRunning}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#D4D4DC]">
                  Or paste text directly (wrap dialogues in &quot;...&quot; for SRT)
                </label>
                <textarea
                  rows={5}
                  value={classicText}
                  onChange={(e) => setClassicText(e.target.value)}
                  disabled={Boolean(classicBookFile) || isRenderRunning}
                  placeholder='Paste your story or script here... Example: "नमस्ते दोस्तों! आज की कहानी शुरू करते हैं।"'
                  className="w-full p-3 rounded-lg bg-[#18181F] border border-white/[0.1] text-sm text-[#F4F4F6] placeholder:text-[#636370] disabled:opacity-40 focus:outline-none focus:border-[#E59A3C]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#D4D4DC] mb-1.5">Source Language</label>
                  <select
                    value={sourceLang}
                    onChange={(e) => setSourceLang(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-[#18181F] border border-white/[0.1] text-xs text-[#F4F4F6]"
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {formatLanguageLabel(l)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#D4D4DC] mb-1.5">Target Language</label>
                  <select
                    value={targetLang}
                    onChange={(e) => handleTargetLangChange(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-[#18181F] border border-white/[0.1] text-xs text-[#F4F4F6]"
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {formatLanguageLabel(l)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#D4D4DC] mb-1.5">Narrator Voice</label>
                  <select
                    value={voice}
                    onChange={(e) => setVoice(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-[#18181F] border border-white/[0.1] text-xs text-[#F4F4F6]"
                  >
                    {availableVoices.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#D4D4DC] mb-1.5">Processing Mode</label>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value as ProcessingMode)}
                    className="w-full h-10 px-3 rounded-lg bg-[#18181F] border border-white/[0.1] text-xs text-[#F4F4F6]"
                  >
                    {PROCESSING_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setClassicFormat('audio')}
                  className={`h-11 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-2 ${
                    classicFormat === 'audio'
                      ? 'bg-[#E59A3C]/15 border-[#E59A3C] text-[#F4F4F6]'
                      : 'bg-[#18181F] border-white/[0.08] text-[#A1A1AE]'
                  }`}
                >
                  <Headphones className="w-4 h-4 text-[#E59A3C]" /> Audio Story (.mp3)
                </button>
                <button
                  type="button"
                  onClick={() => setClassicFormat('video')}
                  className={`h-11 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-2 ${
                    classicFormat === 'video'
                      ? 'bg-[#E59A3C]/15 border-[#E59A3C] text-[#F4F4F6]'
                      : 'bg-[#18181F] border-white/[0.08] text-[#A1A1AE]'
                  }`}
                >
                  <Film className="w-4 h-4 text-[#E59A3C]" /> Picture + Voice (.mp4)
                </button>
              </div>

              {classicFormat === 'video' && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#D4D4DC]" htmlFor="classic-video-engine">
                    Video Renderer
                  </label>
                  <select
                    id="classic-video-engine"
                    value={videoEngine}
                    onChange={(e) => setVideoEngine(e.target.value as VideoEngine)}
                    disabled={isRenderRunning}
                    className="w-full h-9 px-3 rounded-lg bg-[#18181F] border border-white/[0.1] text-xs text-[#F4F4F6] disabled:opacity-50"
                  >
                    <option value="ffmpeg">FFmpeg motion (included)</option>
                    <option value="gemini_omni">Gemini Omni AI video (paid)</option>
                  </select>
                  {videoEngine === 'gemini_omni' && (
                    <p className="text-[10px] leading-relaxed text-[#8E8E9B]">
                      Requires paid Gemini video access; one 6-second clip per scene. Failures use FFmpeg motion.
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={isRenderRunning}
                className="w-full h-11 rounded-lg bg-[#E59A3C] hover:bg-[#EEAA54] text-[#0B0B0E] text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isRenderRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
                <span>
                  {isRenderRunning
                    ? 'Generating…'
                    : classicFormat === 'video'
                      ? 'Generate Picture + Voice Video'
                      : 'Generate Audio Story'}
                </span>
              </button>
            </div>

            <div className="lg:col-span-5 bg-[#141418] border border-white/[0.08] rounded-xl p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#D4D4DC] inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#E59A3C]" /> Team Passcode
                </label>
                <input
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter team passcode"
                  className="w-full h-9 px-3 rounded-lg bg-[#18181F] border border-white/[0.1] text-xs text-[#F4F4F6]"
                />
              </div>

              <div className="space-y-2 border-t border-white/[0.07] pt-3">
                <label className="flex items-center justify-between text-xs text-[#C9C9D3] cursor-pointer">
                  <span>Preview Mode (first 3 chunks)</span>
                  <input
                    type="checkbox"
                    checked={previewLimit}
                    onChange={(e) => setPreviewLimit(e.target.checked)}
                    className="accent-[#E59A3C]"
                  />
                </label>
                <label className="flex items-center justify-between text-xs text-[#C9C9D3] cursor-pointer">
                  <span>SRT shows dialogues in &quot;&quot; only</span>
                  <input
                    type="checkbox"
                    checked={quotesOnlySrt}
                    onChange={(e) => setQuotesOnlySrt(e.target.checked)}
                    className="accent-[#E59A3C]"
                  />
                </label>
                <label className="flex items-center justify-between text-xs text-[#C9C9D3] cursor-pointer">
                  <span>Burned-in captions (Video)</span>
                  <input
                    type="checkbox"
                    checked={burnSubtitles}
                    onChange={(e) => setBurnSubtitles(e.target.checked)}
                    className="accent-[#E59A3C]"
                  />
                </label>
              </div>

              {soundtrackTimelinePanel}
            </div>
          </form>
        </main>
      )}
    </div>
  );
}
