import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ChevronDown,
  Eye,
  EyeOff,
  Film,
  Headphones,
  Loader2,
  Lock,
  Play,
  Volume2,
  AudioWaveform,
  Settings2,
} from 'lucide-react';
import {
  DEFAULT_BGM_DB,
  DEFAULT_MODE,
  DEFAULT_OUTPUT_FORMAT,
  DEFAULT_PREVIEW_MODE,
  DEFAULT_REEL_TONE,
  DEFAULT_SOURCE_LANG,
  DEFAULT_TARGET_LANG,
  DEFAULT_VISUAL_STYLE,
  DEFAULT_VOICE,
  LANGUAGES,
  PROCESSING_MODES,
  REEL_TONES,
  VISUAL_STYLES,
  formatLanguageLabel,
  getLanguageByCode,
} from './data/languages';
import type {
  ActiveJobMeta,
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
  fetchJobStatus,
  loadSavedApiUrl,
  saveApiUrlOverride,
} from './utils/api';
import { ServerSettingsBar } from './components/ServerSettingsBar';
import { FileDropzone } from './components/FileDropzone';
import { ProductionMonitor } from './components/ProductionMonitor';

const POLL_INTERVAL_MS = 3000;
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
  const [passcode, setPasscode] = useState<string>('');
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
  const [formValidationError, setFormValidationError] = useState<string | null>(null);

  // Job & polling state
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [activeJob, setActiveJob] = useState<ActiveJobMeta | null>(null);
  const [jobStatus, setJobStatus] = useState<JobStatusResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isUnreachable, setIsUnreachable] = useState<boolean>(false);
  const [pollAttempt, setPollAttempt] = useState<number>(0);

  const pollTimerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormValidationError(null);

    if (!bookFile) {
      setFormValidationError('Please upload a book file (.json, .pdf, .epub, or .txt) first.');
      return;
    }
    if (!bgmFile) {
      setFormValidationError('Please upload a background music track (.mp3 or .wav) first.');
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
        book: bookFile,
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
        bookName: bookFile.name,
        bgmName: bgmFile.name,
        sourceLang,
        targetLang,
        voice,
        mode,
        bgmDb,
        preview,
        outputFormat,
        visualStyle,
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

  return (
    <div className="min-h-screen bg-[#0C0C0E] text-[#F4F4F6] flex flex-col">
      {/* Top Studio Header */}
      <header className="border-b border-white/[0.08] bg-[#0C0C0E]/95 sticky top-0 z-20 backdrop-blur-sm">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <AudioWaveform className="w-5 h-5 text-[#E59A3C] shrink-0" aria-hidden="true" />
            <span className="font-display text-base sm:text-lg font-semibold tracking-tight text-[#F4F4F6] whitespace-nowrap truncate">
              Indic Book-to-AudioStory Studio
            </span>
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

      {/* Main Studio Content */}
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9 space-y-6">
        {/* Collapsible Server Settings Section */}
        <ServerSettingsBar
          apiUrl={apiUrl}
          isOverridden={isApiOverridden}
          isOpen={isServerSettingsOpen}
          onToggleOpen={() => setIsServerSettingsOpen((prev) => !prev)}
          onSaveApiUrl={handleSaveApiUrl}
          onResetApiUrl={handleResetApiUrl}
          disabled={isSubmitting}
        />

        {/* Intro Heading */}
        <div className="pt-1 pb-1">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#F4F4F6]">
            Multi-Language Audiobook Production
          </h1>
          <p className="mt-1.5 text-sm sm:text-[15px] text-[#A1A1AE] max-w-2xl leading-relaxed">
            Convert manuscripts across all 22 official Indian languages and English into narrated
            audio stories mixed with your custom background score.
          </p>
        </div>

        {/* 2-Column Studio Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Left Column: Production Form */}
          <form
            onSubmit={handleSubmit}
            noValidate
            className="lg:col-span-7 bg-[#141418] border border-white/[0.08] rounded-xl p-6 sm:p-8 space-y-8"
          >
            {/* Section 1: Source Materials */}
            <fieldset disabled={isBusy} className="space-y-4">
              <legend className="text-base font-semibold text-[#F4F4F6] font-display">
                01. Source Files
              </legend>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FileDropzone
                  id="book-file-input"
                  label="Book File"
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
            </fieldset>

            {/* Section 2: Languages, Narrator & Mode */}
            <fieldset
              disabled={isBusy}
              className="border-t border-white/[0.07] pt-7 space-y-5"
            >
              <legend className="text-base font-semibold text-[#F4F4F6] font-display">
                02. Languages &amp; Narration
              </legend>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Source Language */}
                <div>
                  <label
                    htmlFor="source-language"
                    className="block text-sm font-medium text-[#D4D4DC] mb-2"
                  >
                    Source Language
                  </label>
                  <div className="relative">
                    <select
                      id="source-language"
                      value={sourceLang}
                      onChange={(e) => setSourceLang(e.target.value)}
                      className="w-full h-11 pl-3.5 pr-10 rounded-lg bg-[#18181F] border border-white/[0.1] text-sm text-[#F4F4F6] appearance-none focus:outline-none focus:border-[#E59A3C] focus:ring-1 focus:ring-[#E59A3C] disabled:opacity-50 transition-colors"
                    >
                      {LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {formatLanguageLabel(lang)}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-[#8E8E9B] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                {/* Target Language */}
                <div>
                  <label
                    htmlFor="target-language"
                    className="block text-sm font-medium text-[#D4D4DC] mb-2"
                  >
                    Target Language
                  </label>
                  <div className="relative">
                    <select
                      id="target-language"
                      value={targetLang}
                      onChange={(e) => handleTargetLangChange(e.target.value)}
                      className="w-full h-11 pl-3.5 pr-10 rounded-lg bg-[#18181F] border border-white/[0.1] text-sm text-[#F4F4F6] appearance-none focus:outline-none focus:border-[#E59A3C] focus:ring-1 focus:ring-[#E59A3C] disabled:opacity-50 transition-colors"
                    >
                      {LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {formatLanguageLabel(lang)}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-[#8E8E9B] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                {/* Narrator Voice */}
                <div>
                  <div className="flex items-baseline justify-between gap-2 mb-2">
                    <label
                      htmlFor="narrator-voice"
                      className="text-sm font-medium text-[#D4D4DC]"
                    >
                      Narrator Voice
                    </label>
                    <span className="text-xs font-mono text-[#7F7F8D]">
                      {availableVoices.length}{' '}
                      {availableVoices.length === 1 ? 'voice' : 'voices'} [{targetLang}]
                    </span>
                  </div>
                  <div className="relative">
                    <select
                      id="narrator-voice"
                      value={voice}
                      onChange={(e) => setVoice(e.target.value)}
                      className="w-full h-11 pl-3.5 pr-10 rounded-lg bg-[#18181F] border border-white/[0.1] text-sm text-[#F4F4F6] appearance-none focus:outline-none focus:border-[#E59A3C] focus:ring-1 focus:ring-[#E59A3C] disabled:opacity-50 transition-colors"
                    >
                      {availableVoices.map((voiceName) => (
                        <option key={voiceName} value={voiceName}>
                          {voiceName}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-[#8E8E9B] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                {/* Mode */}
                <div>
                  <label
                    htmlFor="processing-mode"
                    className="block text-sm font-medium text-[#D4D4DC] mb-2"
                  >
                    Processing Mode
                  </label>
                  <div className="relative">
                    <select
                      id="processing-mode"
                      value={mode}
                      onChange={(e) => setMode(e.target.value as ProcessingMode)}
                      className="w-full h-11 pl-3.5 pr-10 rounded-lg bg-[#18181F] border border-white/[0.1] text-sm text-[#F4F4F6] appearance-none focus:outline-none focus:border-[#E59A3C] focus:ring-1 focus:ring-[#E59A3C] disabled:opacity-50 transition-colors"
                    >
                      {PROCESSING_MODES.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-[#8E8E9B] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                {/* Reel Tone / Style */}
                <div className="sm:col-span-2">
                  <label
                    htmlFor="reel-tone"
                    className="block text-sm font-medium text-[#D4D4DC] mb-2"
                  >
                    Reel Tone &amp; Voice Delivery
                  </label>
                  <div className="relative">
                    <select
                      id="reel-tone"
                      value={reelTone}
                      onChange={(e) => setReelTone(e.target.value as ReelTone)}
                      className="w-full h-11 pl-3.5 pr-10 rounded-lg bg-[#18181F] border border-white/[0.1] text-sm text-[#F4F4F6] appearance-none focus:outline-none focus:border-[#E59A3C] focus:ring-1 focus:ring-[#E59A3C] disabled:opacity-50 transition-colors"
                    >
                      {REEL_TONES.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-[#8E8E9B] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </div>
            </fieldset>

            {/* Section 3: Output Format, Audio Mix & Access */}
            <fieldset
              disabled={isBusy}
              className="border-t border-white/[0.07] pt-7 space-y-6"
            >
              <legend className="text-base font-semibold text-[#F4F4F6] font-display">
                03. Output, Mixing &amp; Access
              </legend>

              {/* Output Format Selector */}
              <div className="space-y-3">
                <span
                  id="output-format-label"
                  className="block text-sm font-medium text-[#D4D4DC]"
                >
                  Output Format
                </span>

                <div
                  role="radiogroup"
                  aria-labelledby="output-format-label"
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-1 rounded-lg bg-[#101014] border border-white/[0.08]"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={outputFormat === 'audio'}
                    onClick={() => setOutputFormat('audio')}
                    disabled={isBusy}
                    className={`h-11 px-4 rounded-md text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C] disabled:opacity-50 ${
                      outputFormat === 'audio'
                        ? 'bg-[#E59A3C]/16 text-[#F4F4F6] border border-[#E59A3C]/50'
                        : 'text-[#A1A1AE] hover:text-[#F4F4F6] border border-transparent hover:bg-white/[0.03]'
                    }`}
                  >
                    <Headphones
                      className={`w-4 h-4 shrink-0 ${
                        outputFormat === 'audio' ? 'text-[#E59A3C]' : 'text-[#7F7F8D]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>Audio Story (.mp3)</span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={outputFormat === 'video'}
                    onClick={() => setOutputFormat('video')}
                    disabled={isBusy}
                    className={`h-11 px-4 rounded-md text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C] disabled:opacity-50 ${
                      outputFormat === 'video'
                        ? 'bg-[#E59A3C]/16 text-[#F4F4F6] border border-[#E59A3C]/50'
                        : 'text-[#A1A1AE] hover:text-[#F4F4F6] border border-transparent hover:bg-white/[0.03]'
                    }`}
                  >
                    <Film
                      className={`w-4 h-4 shrink-0 ${
                        outputFormat === 'video' ? 'text-[#E59A3C]' : 'text-[#7F7F8D]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>Reel Video 9:16 (.mp4)</span>
                  </button>
                </div>

                {outputFormat === 'video' && (
                  <div className="pt-2 space-y-2">
                    <label
                      htmlFor="visual-style"
                      className="block text-sm font-medium text-[#D4D4DC]"
                    >
                      Visual Style
                    </label>
                    <div className="relative">
                      <select
                        id="visual-style"
                        value={visualStyle}
                        onChange={(e) => setVisualStyle(e.target.value as VisualStyle)}
                        className="w-full h-11 pl-3.5 pr-10 rounded-lg bg-[#18181F] border border-white/[0.1] text-sm text-[#F4F4F6] appearance-none focus:outline-none focus:border-[#E59A3C] focus:ring-1 focus:ring-[#E59A3C] disabled:opacity-50 transition-colors"
                      >
                        {VISUAL_STYLES.map((styleName) => (
                          <option key={styleName} value={styleName}>
                            {styleName}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        className="w-4 h-4 text-[#8E8E9B] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="text-xs text-[#A1A1AE]">
                      Best for 30–60 sec Reels (auto-generates synced visuals &amp; transitions).
                    </p>
                  </div>
                )}
              </div>

              {/* BGM Volume Slider */}
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-4">
                  <div>
                    <label
                      htmlFor="bgm-volume-slider"
                      className="inline-flex items-center gap-2 text-sm font-medium text-[#D4D4DC]"
                    >
                      <Volume2 className="w-4 h-4 text-[#E59A3C]" aria-hidden="true" />
                      <span>BGM Volume</span>
                    </label>
                    <p className="text-xs text-[#8E8E9B] mt-0.5">
                      Adjust background music gain — more negative = quieter
                    </p>
                  </div>

                  <span className="font-mono tabular-nums text-base font-semibold text-[#F4F4F6] shrink-0">
                    {bgmDb} dB
                  </span>
                </div>

                <div className="pt-1">
                  <div className="relative flex items-center h-6">
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 h-1.5 rounded-full bg-[#272732] overflow-hidden pointer-events-none"
                    >
                      <div
                        className="h-full bg-[#E59A3C] rounded-full"
                        style={{ width: `${bgmFillPercent}%` }}
                      />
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
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#7F7F8D] mt-1">
                    <span>-40 dB (Quieter)</span>
                    <span>-24 dB (Default)</span>
                    <span>-5 dB (Louder)</span>
                  </div>
                </div>
              </div>

              {/* Preview Mode Checkbox */}
              <label
                htmlFor="preview-mode-checkbox"
                className={`flex items-start gap-3.5 p-4 rounded-lg bg-[#18181F] border border-white/[0.08] transition-colors ${
                  isBusy ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:border-white/[0.15]'
                }`}
              >
                <input
                  id="preview-mode-checkbox"
                  type="checkbox"
                  checked={preview}
                  onChange={(e) => setPreview(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-white/25 bg-[#0C0C0E] accent-[#E59A3C] focus:ring-2 focus:ring-[#E59A3C] focus:ring-offset-0 shrink-0"
                />
                <div className="min-w-0">
                  <span className="block text-sm font-medium text-[#F4F4F6]">
                    Preview Mode — first 3 chunks only to save credits while testing
                  </span>
                  <span className="block text-xs text-[#8E8E9B] mt-0.5">
                    Uncheck when you are ready to render the complete book.
                  </span>
                </div>
              </label>

              {/* Team Passcode */}
              <div>
                <div className="flex items-baseline justify-between gap-2 mb-2">
                  <label
                    htmlFor="team-passcode"
                    className="inline-flex items-center gap-2 text-sm font-medium text-[#D4D4DC]"
                  >
                    <Lock className="w-3.5 h-3.5 text-[#E59A3C]" aria-hidden="true" />
                    <span>Team Passcode</span>
                  </label>
                  <span className="text-xs font-mono text-[#7F7F8D]">Header: x-passcode</span>
                </div>

                <div className="relative">
                  <input
                    id="team-passcode"
                    type={showPasscode ? 'text' : 'password'}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    autoComplete="off"
                    placeholder="Enter team passcode"
                    className="w-full h-11 pl-3.5 pr-11 rounded-lg bg-[#18181F] border border-white/[0.1] text-sm text-[#F4F4F6] placeholder:text-[#636370] focus:outline-none focus:border-[#E59A3C] focus:ring-1 focus:ring-[#E59A3C] disabled:opacity-50 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((prev) => !prev)}
                    disabled={isBusy}
                    aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md flex items-center justify-center text-[#8E8E9B] hover:text-[#F4F4F6] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C]"
                  >
                    {showPasscode ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            </fieldset>

            {/* Validation Notice & Submit Action */}
            <div className="border-t border-white/[0.07] pt-6 space-y-4">
              {formValidationError && (
                <p
                  role="alert"
                  className="text-sm text-[#FCA5A5] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-lg px-4 py-3"
                >
                  {formValidationError}
                </p>
              )}

              <button
                type="submit"
                disabled={isBusy}
                className="w-full h-12 px-6 rounded-lg bg-[#E59A3C] hover:bg-[#EEAA54] active:bg-[#D98E2E] text-[#0C0C0E] text-sm font-semibold tracking-wide transition-colors inline-flex items-center justify-center gap-2.5 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141418]"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Uploading &amp; Starting Job…</span>
                  </>
                ) : isBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Processing Audio Story…</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                    <span>{outputFormat === 'video' ? 'Create Video Story' : 'Generate Audio Story'}</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Right Column: Live Progress Monitor & Output Audio Player */}
          <div className="lg:col-span-5 lg:sticky lg:top-24">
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
                bookName: bookFile?.name ?? null,
                bgmName: bgmFile?.name ?? null,
              }}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
