import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactElement } from 'react';
import {
  BookOpen,
  Captions,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Film,
  Flame,
  Flower2,
  Headphones,
  Laugh,
  Loader2,
  Lock,
  Megaphone,
  Mic,
  Music,
  Play,
  Settings2,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  DEFAULT_BGM_DB,
  DEFAULT_MODE,
  DEFAULT_OUTPUT_FORMAT,
  DEFAULT_PREVIEW_MODE,
  ASPECT_RATIOS,
  CAPTION_STYLES,
  DEFAULT_ASPECT_RATIO,
  DEFAULT_CAPTION_STYLE,
  DEFAULT_REEL_TONE,
  DEFAULT_SOURCE_LANG,
  DEFAULT_TARGET_LANG,
  DEFAULT_VISUAL_STYLE,
  DEFAULT_VOICE,
  LANGUAGES,
  PROCESSING_MODES,
  REEL_TONE_DETAILS,
  REEL_TONES,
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
  VisualStyle,
} from './types/studio';
import {
  StudioApiError,
  clearApiUrlOverride,
  createAudioStoryJob,
  generateAiScript,
  fetchJobStatus,
  loadSavedApiUrl,
  saveApiUrlOverride,
} from './utils/api';
import { ServerSettingsBar } from './components/ServerSettingsBar';
import { FileDropzone } from './components/FileDropzone';
import { ProductionMonitor } from './components/ProductionMonitor';
import { BrandMark, ChoiceCard, SelectField, StepCard, Toggle } from './components/ui';

const POLL_INTERVAL_MS = 3000;
const PASSCODE_STORAGE_KEY = 'indic_audiostory_passcode'; // session only, cleared when the tab closes
const BGM_MIN_DB = -40;
const BGM_MAX_DB = -5;

const BOOK_EXTENSIONS = ['.json', '.pdf', '.epub', '.txt'] as const;
const BGM_EXTENSIONS = ['.mp3', '.wav'] as const;

export default function App() {
  // Backend URL configuration (VITE_API_URL + localStorage override)
  const initialConfig = useMemo(() => loadSavedApiUrl(), []);
  const [apiUrl, setApiUrl] = useState<string>(initialConfig.url);
  const [isApiOverridden, setIsApiOverridden] = useState<boolean>(initialConfig.isOverridden);
  const [isServerSettingsOpen, setIsServerSettingsOpen] = useState<boolean>(false);

  // Studio form state
  const [passcode, setPasscode] = useState<string>(() => {
    try {
      return window.sessionStorage.getItem(PASSCODE_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [showPasscode, setShowPasscode] = useState<boolean>(false);
  const [sourceLang, setSourceLang] = useState<string>(DEFAULT_SOURCE_LANG);
  const [targetLang, setTargetLang] = useState<string>(DEFAULT_TARGET_LANG);
  const [voice, setVoice] = useState<string>(DEFAULT_VOICE);
  const [mode, setMode] = useState<ProcessingMode>(DEFAULT_MODE);
  const [bookFile, setBookFile] = useState<File | null>(null);
  const [bgmFile, setBgmFile] = useState<File | null>(null);
  const [bgmDb, setBgmDb] = useState<number>(DEFAULT_BGM_DB);
  const [preview, setPreview] = useState<boolean>(DEFAULT_PREVIEW_MODE);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>(DEFAULT_OUTPUT_FORMAT);
  const [visualStyle, setVisualStyle] = useState<VisualStyle>(DEFAULT_VISUAL_STYLE);
  const [reelTone, setReelTone] = useState<ReelTone>(DEFAULT_REEL_TONE);
  const [enableSfx, setEnableSfx] = useState<boolean>(true);
  const [burnSubtitles, setBurnSubtitles] = useState<boolean>(true);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(DEFAULT_ASPECT_RATIO);
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>(DEFAULT_CAPTION_STYLE);
  const [scriptSource, setScriptSource] = useState<'file' | 'text'>('file');
  const [scriptText, setScriptText] = useState<string>('');
  const [aiIdea, setAiIdea] = useState<string>('');
  const [aiDurationSec, setAiDurationSec] = useState<number>(35);
  const [isGeneratingScript, setIsGeneratingScript] = useState<boolean>(false);
  const [scriptGenError, setScriptGenError] = useState<string | null>(null);
  const [formValidationError, setFormValidationError] = useState<string | null>(null);

  // Job & polling state
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [activeJob, setActiveJob] = useState<ActiveJobMeta | null>(null);
  const [jobStatus, setJobStatus] = useState<JobStatusResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isUnreachable, setIsUnreachable] = useState<boolean>(false);
  const [pollAttempt, setPollAttempt] = useState<number>(0);

  const monitorRef = useRef<HTMLDivElement | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // On narrow screens the monitor sits below the form: bring it into view when a job starts.
  useEffect(() => {
    if (activeJob && window.matchMedia('(max-width: 1023px)').matches) {
      monitorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [activeJob]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(PASSCODE_STORAGE_KEY, passcode);
    } catch {
      // storage unavailable: the passcode simply isn't remembered
    }
  }, [passcode]);

  const targetLanguageOption = useMemo(() => getLanguageByCode(targetLang), [targetLang]);
  const availableVoices = targetLanguageOption.voices;

  const isBusy =
    isSubmitting ||
    (activeJob !== null &&
      !errorMessage &&
      jobStatus?.status !== 'completed' &&
      jobStatus?.status !== 'failed');

  // Automatically update Narrator Voice when Target Language changes
  const handleTargetLangChange = (nextTargetCode: string) => {
    setTargetLang(nextTargetCode);
    const nextLang = getLanguageByCode(nextTargetCode);
    if (!nextLang.voices.includes(voice)) {
      setVoice(nextLang.voices[0]);
    }
  };

  const handleSaveApiUrl = (nextRawUrl: string) => {
    const saved = saveApiUrlOverride(nextRawUrl);
    setApiUrl(saved);
    setIsApiOverridden(true);
  };

  const handleResetApiUrl = () => {
    const restored = clearApiUrlOverride();
    setApiUrl(restored);
    setIsApiOverridden(false);
  };

  // Silently wake up the Render backend while the user configures their job
  useEffect(() => {
    if (!apiUrl) return;
    const controller = new AbortController();
    fetch(`${apiUrl}/`, { method: 'GET', signal: controller.signal }).catch(() => {});
    return () => controller.abort();
  }, [apiUrl]);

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

  // Poll GET ${API_URL}/api/status/${job_id} every 3 seconds while job is active
  useEffect(() => {
    if (!activeJob) {
      stopPolling();
      return;
    }

    let cancelled = false;
    let consecutiveErrors = 0;
    const MAX_TRANSIENT_RETRIES = 3;

    const runPoll = async () => {
      if (cancelled) return;

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const statusData = await fetchJobStatus(
          activeJob.apiBaseUrl,
          activeJob.jobId,
          controller.signal
        );

        if (cancelled) return;

        consecutiveErrors = 0;
        setJobStatus(statusData);
        setErrorMessage(null);
        setIsUnreachable(false);

        if (statusData.status === 'completed' || statusData.status === 'failed') {
          if (statusData.status === 'failed' && statusData.error) {
            setErrorMessage(statusData.error);
          }
          return;
        }

        pollTimerRef.current = window.setTimeout(runPoll, POLL_INTERVAL_MS);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }

        const isTransient =
          !(err instanceof StudioApiError) ||
          err.isNetworkError ||
          (err.status !== undefined && err.status >= 500);

        if (isTransient && consecutiveErrors < MAX_TRANSIENT_RETRIES) {
          consecutiveErrors += 1;
          pollTimerRef.current = window.setTimeout(runPoll, POLL_INTERVAL_MS * 2);
          return;
        }

        if (err instanceof StudioApiError) {
          setErrorMessage(err.message);
          setIsUnreachable(err.isNetworkError);
        } else {
          setErrorMessage('Unexpected error while checking job status.');
          setIsUnreachable(true);
        }
      }
    };

    runPoll();

    return () => {
      cancelled = true;
      stopPolling();
    };
  }, [activeJob, pollAttempt, stopPolling]);

  const handleRetryPoll = () => {
    if (!activeJob) return;
    setErrorMessage(null);
    setIsUnreachable(false);
    setPollAttempt((count) => count + 1);
  };

  const handleResetJob = () => {
    stopPolling();
    setActiveJob(null);
    setJobStatus(null);
    setErrorMessage(null);
    setIsUnreachable(false);
  };

  const handleGenerateScript = async () => {
    setScriptGenError(null);
    if (!aiIdea.trim()) {
      setScriptGenError('Type a short topic or idea first.');
      return;
    }
    if (!passcode.trim()) {
      setScriptGenError('Enter your Team Passcode in Step 5 first so the server can generate a script.');
      return;
    }
    setIsGeneratingScript(true);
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
      setFormValidationError(null);
    } catch (err) {
      setScriptGenError(err instanceof Error ? err.message : 'Failed to generate script.');
    } finally {
      setIsGeneratingScript(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormValidationError(null);

    const hasScript = scriptSource === 'file' ? Boolean(bookFile) : Boolean(scriptText.trim());
    if (!hasScript) {
      setFormValidationError(
        scriptSource === 'file'
          ? 'Please upload a script file (.json, .pdf, .epub, or .txt) first.'
          : 'Please paste your script or generate one from an idea first.'
      );
      return;
    }
    if (!bgmFile) {
      setFormValidationError('Please upload a background music track (.mp3 or .wav) first.');
      return;
    }

    if (!passcode.trim()) {
      setFormValidationError('Please enter your team passcode to start generating.');
      return;
    }

    stopPolling();
    setIsSubmitting(true);
    setActiveJob(null);
    setJobStatus(null);
    setErrorMessage(null);
    setIsUnreachable(false);

    try {
      const { job_id } = await createAudioStoryJob(apiUrl, {
        book: scriptSource === 'file' ? bookFile : null,
        scriptText: scriptSource === 'text' ? scriptText : '',
        bgm: bgmFile,
        sourceLang,
        targetLang,
        voice,
        mode,
        bgmDb,
        preview,
        outputFormat,
        visualStyle,
        reelTone,
        enableSfx: enableSfx && REEL_TONE_DETAILS[reelTone].allowsSfx,
        burnSubtitles,
        aspectRatio,
        captionStyle,
        passcode,
      });

      setJobStatus({
        status: 'queued',
        current: 0,
        total: 0,
      });
      setActiveJob({
        jobId: job_id,
        apiBaseUrl: apiUrl,
        bookName: scriptSource === 'file' && bookFile ? bookFile.name : 'AI_Script.txt',
        bgmName: bgmFile.name,
        aspectRatio,
        captionStyle,
        sourceLang,
        targetLang,
        voice,
        mode,
        bgmDb,
        preview,
        outputFormat,
        visualStyle,
        reelTone,
        startedAt: Date.now(),
      });
    } catch (err) {
      if (err instanceof StudioApiError) {
        setErrorMessage(err.message);
        setIsUnreachable(err.isNetworkError);
      } else {
        setErrorMessage('Failed to create audio story job. Please check your server configuration.');
        setIsUnreachable(true);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Calculate percentage fill for the BGM volume slider track (-40 to -5)
  const bgmFillPercent = ((bgmDb - BGM_MIN_DB) / (BGM_MAX_DB - BGM_MIN_DB)) * 100;
  const toneDetail = REEL_TONE_DETAILS[reelTone];
  const isVideo = outputFormat === 'video';

  const checklist = [
    { label: 'Script uploaded', done: bookFile !== null },
    { label: 'Background music uploaded', done: bgmFile !== null },
    { label: 'Team passcode entered', done: passcode.trim().length > 0 },
  ];
  const readyCount = checklist.filter((c) => c.done).length;

  const toneIcons: Record<ReelTone, ReactElement> = {
    comedy: <Laugh className="w-[18px] h-[18px]" />,
    solo: <Mic className="w-[18px] h-[18px]" />,
    motivational: <Flame className="w-[18px] h-[18px]" />,
    sales: <Megaphone className="w-[18px] h-[18px]" />,
    devotional: <Flower2 className="w-[18px] h-[18px]" />,
  };

  return (
    <div className="min-h-screen bg-[#0C0C0E] text-[#F4F4F6] flex flex-col">
      {/* Top Studio Header */}
      <header className="border-b border-white/[0.08] bg-[#0C0C0E]/95 sticky top-0 z-20 backdrop-blur-sm">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <BrandMark className="w-9 h-9 shrink-0" />
            <div className="min-w-0 leading-tight">
              <span className="block font-display text-base font-semibold tracking-tight truncate">
                Reel &amp; AudioStory <span className="text-[#E59A3C]">Studio</span>
              </span>
              <span className="hidden sm:block text-[11px] text-[#7F7F8D]">Narrated stories and animated Reels in Indian languages</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsServerSettingsOpen((prev) => !prev)}
            className="h-9 px-3.5 rounded-lg bg-[#16161C] hover:bg-[#1E1E26] border border-white/[0.09] text-xs font-medium text-[#D4D4DC] inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C]"
          >
            <Settings2 className="w-3.5 h-3.5 text-[#E59A3C]" aria-hidden="true" />
            <span>Server Settings</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-10 space-y-7">
        <ServerSettingsBar
          apiUrl={apiUrl}
          isOverridden={isApiOverridden}
          isOpen={isServerSettingsOpen}
          onToggleOpen={() => setIsServerSettingsOpen((prev) => !prev)}
          onSaveApiUrl={handleSaveApiUrl}
          onResetApiUrl={handleResetApiUrl}
          disabled={isSubmitting}
        />

        {/* Hero */}
        <div className="space-y-4">
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-[#F4F4F6] leading-[1.1]">
            Turn any script into a{' '}
            <span className="bg-gradient-to-r from-[#F6BE6E] to-[#E59A3C] bg-clip-text text-transparent">narrated Reel</span>
          </h1>
          <p className="text-base text-[#A1A1AE] max-w-2xl leading-relaxed">
            Upload a script and a music track, choose a language, voice and tone. We narrate it, mix the music, add
            fitting sound effects, and can animate it into a vertical Reel.
          </p>
          <ul className="flex flex-wrap gap-2 pt-1" aria-label="Highlights">
            {[`${LANGUAGES.length} languages`, `${REEL_TONES.length} tones`, 'MP3 or 9:16 MP4', 'Captions and sound effects'].map((item) => (
              <li key={item} className="px-3 py-1 rounded-full text-xs font-medium text-[#C9C9D3] bg-white/[0.04] border border-white/[0.08]">
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          <form onSubmit={handleSubmit} noValidate className="lg:col-span-7 space-y-5">
            {/* Step 1: Script & Music */}
            <StepCard step={1} title="Script & background music" description="Upload a file, paste your script, or draft one from a 1-line idea with AI." disabled={isBusy}>
              <div className="inline-flex p-1 rounded-lg bg-[#101014] border border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setScriptSource('file')}
                  className={`h-8 px-3.5 rounded-md text-xs font-medium transition-colors ${
                    scriptSource === 'file' ? 'bg-[#E59A3C]/20 text-[#F4F4F6] border border-[#E59A3C]/50' : 'text-[#A1A1AE] hover:text-[#F4F4F6]'
                  }`}
                >
                  Upload File
                </button>
                <button
                  type="button"
                  onClick={() => setScriptSource('text')}
                  className={`h-8 px-3.5 rounded-md text-xs font-medium transition-colors ${
                    scriptSource === 'text' ? 'bg-[#E59A3C]/20 text-[#F4F4F6] border border-[#E59A3C]/50' : 'text-[#A1A1AE] hover:text-[#F4F4F6]'
                  }`}
                >
                  Write / AI Idea
                </button>
              </div>

              {scriptSource === 'text' && (
                <div className="space-y-3 rounded-lg bg-[#101014] border border-white/[0.08] p-4">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={aiIdea}
                      onChange={(e) => setAiIdea(e.target.value)}
                      placeholder="Idea: e.g. Funny 30-sec skit about Kolkata traffic..."
                      className="flex-1 h-10 px-3 rounded-lg bg-[#18181F] border border-white/[0.1] text-sm text-[#F4F4F6] placeholder:text-[#636370] focus:outline-none focus:border-[#E59A3C]"
                    />
                    <select
                      value={aiDurationSec}
                      onChange={(e) => setAiDurationSec(Number(e.target.value))}
                      aria-label="Script length"
                      className="h-10 px-2.5 rounded-lg bg-[#18181F] border border-white/[0.1] text-xs text-[#F4F4F6] focus:outline-none focus:border-[#E59A3C]"
                    >
                      <option value={30}>30 sec</option>
                      <option value={45}>45 sec</option>
                      <option value={60}>60 sec</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleGenerateScript}
                      disabled={isGeneratingScript || isBusy}
                      className="h-10 px-4 rounded-lg bg-[#E59A3C] hover:bg-[#EEAA54] text-[#0C0C0E] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                    >
                      {isGeneratingScript ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      <span>{isGeneratingScript ? 'Drafting…' : 'Draft Script'}</span>
                    </button>
                  </div>
                  {scriptGenError && <p className="text-xs text-[#FCA5A5]">{scriptGenError}</p>}
                  <textarea
                    rows={5}
                    value={scriptText}
                    onChange={(e) => {
                      setScriptText(e.target.value);
                      setFormValidationError(null);
                    }}
                    placeholder="Paste your narration script here, or click Draft Script above..."
                    className="w-full p-3 rounded-lg bg-[#18181F] border border-white/[0.1] text-sm text-[#F4F4F6] placeholder:text-[#636370] focus:outline-none focus:border-[#E59A3C] resize-y"
                  />
                </div>
              )}

              <div className={`grid grid-cols-1 ${scriptSource === 'file' ? 'sm:grid-cols-2' : ''} gap-4`}>
                {scriptSource === 'file' && (
                  <FileDropzone
                    id="book-file-input"
                    label="Script / Book"
                    kind="book"
                    accept=".json,.pdf,.epub,.txt"
                    allowedExtensions={BOOK_EXTENSIONS}
                    formatHint=".json, .pdf, .epub, .txt"
                    file={bookFile}
                    onFileSelect={(file) => {
                      setBookFile(file);
                      setFormValidationError(null);
                    }}
                    disabled={isBusy}
                  />
                )}
                <FileDropzone
                  id="bgm-file-input"
                  label="Background Music"
                  kind="bgm"
                  accept=".mp3,.wav"
                  allowedExtensions={BGM_EXTENSIONS}
                  formatHint=".mp3, .wav"
                  file={bgmFile}
                  onFileSelect={(file) => {
                    setBgmFile(file);
                    setFormValidationError(null);
                  }}
                  disabled={isBusy}
                />
              </div>
            </StepCard>

            {/* Step 2: Language & narrator */}
            <StepCard step={2} title="Language & narrator" description="Choose what the script is written in and who reads it." disabled={isBusy}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <SelectField id="source-language" label="Script language" value={sourceLang} onChange={setSourceLang}>
                  {LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {formatLanguageLabel(lang)}
                    </option>
                  ))}
                </SelectField>
                <SelectField id="target-language" label="Narration language" value={targetLang} onChange={handleTargetLangChange}>
                  {LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {formatLanguageLabel(lang)}
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  id="narrator-voice"
                  label="Narrator voice"
                  value={voice}
                  onChange={setVoice}
                  hint={`${availableVoices.length} ${availableVoices.length === 1 ? 'voice' : 'voices'}`}
                >
                  {availableVoices.map((voiceName) => (
                    <option key={voiceName} value={voiceName}>
                      {voiceName}
                    </option>
                  ))}
                </SelectField>
                <SelectField id="processing-mode" label="What should we do?" value={mode} onChange={(v) => setMode(v as ProcessingMode)}>
                  {PROCESSING_MODES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </SelectField>
              </div>
            </StepCard>

            {/* Step 3: Format */}
            <StepCard step={3} title="Choose your format" description="A narrated audio story, or a ready-to-post animated Reel." disabled={isBusy}>
              <div role="radiogroup" aria-label="Output format" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ChoiceCard
                  selected={!isVideo}
                  onSelect={() => setOutputFormat('audio')}
                  icon={<Headphones className="w-[18px] h-[18px]" />}
                  title="Audio Story"
                  description="Narration with background music (.mp3)"
                />
                <ChoiceCard
                  selected={isVideo}
                  onSelect={() => setOutputFormat('video')}
                  icon={<Film className="w-[18px] h-[18px]" />}
                  title="Animated Reel"
                  description="Vertical 9:16 video with captions (.mp4)"
                />
              </div>

              {isVideo && (
                <div>
                  <span id="visual-style-label" className="block text-sm font-medium text-[#D4D4DC] mb-2.5">
                    Visual style
                  </span>
                  <div role="radiogroup" aria-labelledby="visual-style-label" className="flex flex-wrap gap-2">
                    {VISUAL_STYLES.map((styleName) => (
                      <button
                        key={styleName}
                        type="button"
                        role="radio"
                        aria-checked={visualStyle === styleName}
                        onClick={() => setVisualStyle(styleName)}
                        className={`h-9 px-3.5 rounded-full text-[13px] font-medium border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C] ${
                          visualStyle === styleName
                            ? 'border-[#E59A3C]/70 bg-[#E59A3C]/15 text-[#F4F4F6]'
                            : 'border-white/[0.1] text-[#A1A1AE] hover:text-[#F4F4F6] hover:border-white/[0.22]'
                        }`}
                      >
                        {styleName}
                      </button>
                    ))}
                  </div>

                  <span id="aspect-ratio-label" className="block text-sm font-medium text-[#D4D4DC] mt-5 mb-2.5">
                    Aspect ratio
                  </span>
                  <div role="radiogroup" aria-labelledby="aspect-ratio-label" className="flex flex-wrap gap-2">
                    {ASPECT_RATIOS.map((ar) => (
                      <button
                        key={ar.value}
                        type="button"
                        role="radio"
                        aria-checked={aspectRatio === ar.value}
                        onClick={() => setAspectRatio(ar.value)}
                        className={`h-9 px-3.5 rounded-full text-[13px] font-medium border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C] ${
                          aspectRatio === ar.value
                            ? 'border-[#E59A3C]/70 bg-[#E59A3C]/15 text-[#F4F4F6]'
                            : 'border-white/[0.1] text-[#A1A1AE] hover:text-[#F4F4F6] hover:border-white/[0.22]'
                        }`}
                      >
                        {ar.label} <span className="text-[11px] opacity-70">· {ar.hint}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </StepCard>

            {/* Step 4: Tone */}
            <StepCard step={4} title="Pick the tone" description="Sets the voice delivery, pacing, camera energy and sound effects." disabled={isBusy}>
              <div role="radiogroup" aria-label="Reel tone" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {REEL_TONES.map((item, i) => {
                  const d = REEL_TONE_DETAILS[item.value];
                  return (
                    <ChoiceCard
                      key={item.value}
                      selected={reelTone === item.value}
                      onSelect={() => setReelTone(item.value)}
                      icon={toneIcons[item.value]}
                      title={d.title}
                      description={d.blurb}
                      traits={d.traits}
                      className={i === REEL_TONES.length - 1 && REEL_TONES.length % 2 === 1 ? 'sm:col-span-2' : ''}
                    />
                  );
                })}
              </div>

              <div className="space-y-3">
                <Toggle
                  id="sfx-toggle"
                  checked={enableSfx && toneDetail.allowsSfx}
                  onChange={setEnableSfx}
                  disabled={!toneDetail.allowsSfx}
                  icon={<Sparkles className="w-[18px] h-[18px]" />}
                  label="Smart sound effects"
                  description={
                    toneDetail.allowsSfx
                      ? 'Trending meme sounds placed where the script calls for them. Reels also end with a laugh.'
                      : 'Turned off for devotional content to keep it respectful.'
                  }
                />
                {isVideo && (
                  <Toggle
                    id="captions-toggle"
                    checked={burnSubtitles}
                    onChange={setBurnSubtitles}
                    icon={<Captions className="w-[18px] h-[18px]" />}
                    label="Burned-in captions"
                    description="Animated Hinglish captions on the video. You can still download the .srt file."
                  />
                )}
                {isVideo && burnSubtitles && (
                  <div className="pt-1">
                    <span id="caption-style-label" className="block text-xs font-medium text-[#A1A1AE] mb-2">
                      Caption style
                    </span>
                    <div role="radiogroup" aria-labelledby="caption-style-label" className="flex flex-wrap gap-2">
                      {CAPTION_STYLES.map((cs) => (
                        <button
                          key={cs.value}
                          type="button"
                          role="radio"
                          aria-checked={captionStyle === cs.value}
                          onClick={() => setCaptionStyle(cs.value)}
                          className={`h-8 px-3 rounded-full text-xs font-medium border transition-colors ${
                            captionStyle === cs.value
                              ? 'border-[#E59A3C]/70 bg-[#E59A3C]/15 text-[#F4F4F6]'
                              : 'border-white/[0.1] text-[#A1A1AE] hover:text-[#F4F4F6]'
                          }`}
                        >
                          {cs.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </StepCard>

            {/* Step 5: Mix & generate */}
            <StepCard step={5} title="Mix & generate" description="Set the music level, then start. Preview is the cheapest way to test." disabled={isBusy}>
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-4">
                  <label htmlFor="bgm-volume-slider" className="inline-flex items-center gap-2 text-sm font-medium text-[#D4D4DC]">
                    <Volume2 className="w-4 h-4 text-[#E59A3C]" aria-hidden="true" />
                    <span>Music volume</span>
                  </label>
                  <span className="font-mono tabular-nums text-base font-semibold text-[#F4F4F6] shrink-0">{bgmDb} dB</span>
                </div>
                <div className="relative flex items-center h-6">
                  <div aria-hidden="true" className="absolute inset-x-0 h-1.5 rounded-full bg-[#272732] overflow-hidden pointer-events-none">
                    <div className="h-full bg-[#E59A3C] rounded-full" style={{ width: `${bgmFillPercent}%` }} />
                  </div>
                  <input
                    id="bgm-volume-slider"
                    type="range"
                    min={BGM_MIN_DB}
                    max={BGM_MAX_DB}
                    step={1}
                    value={bgmDb}
                    onChange={(e) => setBgmDb(Number(e.target.value))}
                    className="studio-slider relative z-10 w-full h-6"
                  />
                </div>
                <div className="flex justify-between text-[11px] font-mono text-[#7F7F8D]">
                  <span>Quieter</span>
                  <span>Default -24</span>
                  <span>Louder</span>
                </div>
              </div>

              <Toggle
                id="preview-mode-checkbox"
                checked={preview}
                onChange={setPreview}
                icon={<Play className="w-[18px] h-[18px]" />}
                label="Preview mode"
                description="Only the first 3 parts of the script, to test quickly and save credits. Turn off for the full render."
              />

              <div>
                <div className="flex items-baseline justify-between gap-2 mb-2">
                  <label htmlFor="team-passcode" className="inline-flex items-center gap-2 text-sm font-medium text-[#D4D4DC]">
                    <Lock className="w-3.5 h-3.5 text-[#E59A3C]" aria-hidden="true" />
                    <span>Team passcode</span>
                  </label>
                  <span className="text-xs text-[#7F7F8D]">Remembered for this tab only</span>
                </div>
                <div className="relative">
                  <input
                    id="team-passcode"
                    type={showPasscode ? 'text' : 'password'}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    autoComplete="off"
                    placeholder="Enter team passcode"
                    className="w-full h-11 pl-3.5 pr-11 rounded-lg bg-[#18181F] border border-white/[0.1] hover:border-white/[0.18] text-sm text-[#F4F4F6] placeholder:text-[#636370] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C] disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((prev) => !prev)}
                    disabled={isBusy}
                    aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md flex items-center justify-center text-[#8E8E9B] hover:text-[#F4F4F6] hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C]"
                  >
                    {showPasscode ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              {/* Readiness checklist */}
              <ul className="rounded-lg border border-white/[0.08] bg-[#101014] divide-y divide-white/[0.06]" aria-label="Before you start">
                {checklist.map((item) => (
                  <li key={item.label} className="flex items-center gap-2.5 px-4 py-2.5 text-sm">
                    {item.done ? (
                      <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" aria-hidden="true" />
                    ) : (
                      <Circle className="w-4 h-4 text-[#5C5C69] shrink-0" aria-hidden="true" />
                    )}
                    <span className={item.done ? 'text-[#D4D4DC]' : 'text-[#8E8E9B]'}>{item.label}</span>
                    <span className="sr-only">{item.done ? '(done)' : '(missing)'}</span>
                  </li>
                ))}
              </ul>

              {formValidationError && (
                <p role="alert" className="text-sm text-[#FCA5A5] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-lg px-4 py-3">
                  {formValidationError}
                </p>
              )}

              <button
                type="submit"
                disabled={isBusy}
                className="w-full h-12 px-6 rounded-lg bg-[#E59A3C] hover:bg-[#EEAA54] active:bg-[#D98E2E] text-[#0C0C0E] text-sm font-semibold tracking-tight inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141418]"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Uploading &amp; starting…</span>
                  </>
                ) : isBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>{isVideo ? 'Creating your Reel…' : 'Creating your audio story…'}</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                    <span>
                      {isVideo ? 'Create Reel' : 'Generate Audio Story'}
                      {preview ? ' (preview)' : ''}
                    </span>
                  </>
                )}
              </button>
              {readyCount < checklist.length && !isBusy && (
                <p className="text-xs text-[#8E8E9B] text-center -mt-2">
                  {checklist.length - readyCount} thing{checklist.length - readyCount === 1 ? '' : 's'} left before you can start
                </p>
              )}
            </StepCard>
          </form>

          {/* Right Column: Live Progress Monitor & Output Player */}
          <div ref={monitorRef} className="lg:col-span-5 lg:sticky lg:top-24 scroll-mt-20">
            <ProductionMonitor
              isSubmitting={isSubmitting}
              activeJob={activeJob}
              jobStatus={jobStatus}
              errorMessage={errorMessage}
              isUnreachable={isUnreachable}
              onRetryPoll={handleRetryPoll}
              onResetJob={handleResetJob}
              onOpenServerSettings={() => setIsServerSettingsOpen(true)}
              draftSummary={{
                sourceLang,
                targetLang,
                voice,
                mode,
                bgmDb,
                preview,
                outputFormat,
                visualStyle,
                reelTone,
                aspectRatio,
                bookName: scriptSource === 'file' ? (bookFile?.name ?? null) : (scriptText.trim() ? 'AI_Script.txt' : null),
                bgmName: bgmFile?.name ?? null,
              }}
            />
          </div>
        </div>
      </main>

      <footer className="border-t border-white/[0.07] mt-4">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#7F7F8D]">
          <span className="inline-flex items-center gap-2">
            <BrandMark className="w-4 h-4" />
            Reel &amp; AudioStory Studio
          </span>
          <span>Narration powered by Bodhan Indic-Speak</span>
        </div>
      </footer>
    </div>
  );
}
