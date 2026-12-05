# Indic Book to AudioStory Studio — readable source bundle

Extracted from `indic-book-to-audiostory-studio.zip`. No zip needed. Source tree; `dist/`, `node_modules/`, `.git/`, images and secrets excluded. Edit files under `src/`, then rebuild.

## File tree
```
.env.example
index.html
metadata.json
package.json
README.md
src\App.tsx
src\components\FileDropzone.tsx
src\components\ProductionMonitor.tsx
src\components\ServerSettingsBar.tsx
src\data\languages.ts
src\index.css
src\main.tsx
src\types\studio.ts
src\utils\api.ts
tsconfig.json
vite.config.ts
```

## .env.example
```ini
# VITE_API_URL: Base URL for the external FastAPI audiobook backend (e.g. https://your-backend.onrender.com)
# Leave empty to use same-origin relative /api routes, or override in the app's Server Settings panel.
VITE_API_URL=""

# APP_URL: The URL where this applet is hosted.
APP_URL="MY_APP_URL"

``````

## index.html
```html
<!doctype html>
<html lang="en" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Indic Book-to-AudioStory Studio</title>
    <meta
      name="description"
      content="Convert books into multi-language Indian audiobooks with background music via an external FastAPI backend."
    />
    <meta property="og:title" content="Indic Book-to-AudioStory Studio" />
    <meta
      property="og:description"
      content="Convert books into multi-language Indian audiobooks with background music via an external FastAPI backend."
    />
    <meta property="og:type" content="website" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,600;12..96,700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
      rel="stylesheet"
    />
  </head>
  <body class="bg-[#0C0C0E] text-[#F4F4F6] antialiased selection:bg-[#E59A3C]/30 selection:text-[#FDE8C8]">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>

``````

## metadata.json
```json
{
  "name": "Indic Book-to-AudioStory Studio",
  "description": "Convert books into multi-language Indian audiobooks with background music via an external FastAPI backend.",
  "requestFramePermissions": [],
  "majorCapabilities": ["MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API"]
}

``````

## package.json
```json
{
  "name": "react-example",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite --port=3000 --host=0.0.0.0",
    "build": "vite build",
    "preview": "vite preview",
    "clean": "rm -rf dist server.js",
    "lint": "tsc --noEmit"
  },
  "dependencies": {
    "@google/genai": "^2.4.0",
    "@tailwindcss/vite": "^4.3.3",
    "@vitejs/plugin-react": "^6.1.1",
    "lucide-react": "^0.546.0",
    "react": "^19.0.1",
    "react-dom": "^19.0.1",
    "vite": "^8.3.0",
    "express": "^4.21.2",
    "dotenv": "^17.2.3",
    "motion": "^12.23.24"
  },
  "devDependencies": {
    "@types/node": "^22.14.0",
    "@types/react": "^19.3.0",
    "@types/react-dom": "^19.3.0",
    "autoprefixer": "^10.4.21",
    "tailwindcss": "^4.3.3",
    "tsx": "^4.21.0",
    "typescript": "^7.0.2",
    "@types/express": "^4.17.21"
  }
}

``````

## README.md
```md
<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/70e8dd8f-c584-42fc-99ff-f7ada51780b7

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

``````

## src\App.tsx
```tsx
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
  DEFAULT_SOURCE_LANG,
  DEFAULT_TARGET_LANG,
  DEFAULT_VISUAL_STYLE,
  DEFAULT_VOICE,
  LANGUAGES,
  PROCESSING_MODES,
  VISUAL_STYLES,
  formatLanguageLabel,
  getLanguageByCode,
} from './data/languages';
import type {
  ActiveJobMeta,
  JobStatusResponse,
  OutputFormat,
  ProcessingMode,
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
                    <span>Generate Audio Story</span>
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

``````

## src\components\FileDropzone.tsx
```tsx
import { useRef, useState, type DragEvent, type ChangeEvent, type KeyboardEvent } from 'react';
import { BookOpen, Music, Upload, X, FileCheck2 } from 'lucide-react';
import { formatFileSize } from '../utils/api';

interface FileDropzoneProps {
  id: string;
  label: string;
  kind: 'book' | 'bgm';
  accept: string;
  allowedExtensions: readonly string[];
  formatHint: string;
  file: File | null;
  onFileSelect: (file: File | null) => void;
  disabled?: boolean;
}

export function FileDropzone({
  id,
  label,
  kind,
  accept,
  allowedExtensions,
  formatHint,
  file,
  onFileSelect,
  disabled = false,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  const validateAndPick = (candidate: File | null | undefined) => {
    if (!candidate) return;
    const lowerName = candidate.name.toLowerCase();
    const isValid = allowedExtensions.some((ext) => lowerName.endsWith(ext));

    if (!isValid) {
      setFileError(`Unsupported format. Please select ${formatHint}.`);
      return;
    }

    setFileError(null);
    onFileSelect(candidate);
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    validateAndPick(selected);
    // Allow re-selecting the same file after clearing
    e.target.value = '';
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!disabled) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    const dropped = e.dataTransfer.files?.[0];
    validateAndPick(dropped);
  };

  const openPicker = () => {
    if (!disabled) {
      inputRef.current?.click();
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openPicker();
    }
  };

  const Icon = kind === 'book' ? BookOpen : Music;

  return (
    <div className="flex flex-col">
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <label htmlFor={id} className="text-sm font-medium text-[#F4F4F6]">
          {label}
        </label>
        <span className="text-xs font-mono text-[#7F7F8D]">{formatHint}</span>
      </div>

      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={accept}
        onChange={handleInputChange}
        disabled={disabled}
        className="sr-only"
      />

      {file ? (
        <div className="flex items-center justify-between gap-3 min-h-[104px] px-4 py-3.5 rounded-lg bg-[#1A1A21] border border-[#E59A3C]/40 transition-colors">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-md bg-[#E59A3C]/12 border border-[#E59A3C]/25 flex items-center justify-center shrink-0 mt-0.5">
              <FileCheck2 className="w-4 h-4 text-[#E59A3C]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p
                className="text-sm font-medium text-[#F4F4F6] truncate"
                title={file.name}
              >
                {file.name}
              </p>
              <div className="flex items-center gap-2 mt-1 text-xs text-[#A1A1AE]">
                <span className="font-mono tabular-nums">{formatFileSize(file.size)}</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={openPicker}
                  disabled={disabled}
                  className="text-[#E59A3C] hover:text-[#F0AD54] font-medium transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:underline"
                >
                  Replace
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setFileError(null);
              onFileSelect(null);
            }}
            disabled={disabled}
            aria-label={`Remove ${label}`}
            className="w-9 h-9 rounded-md flex items-center justify-center text-[#A1A1AE] hover:text-[#F4F4F6] hover:bg-white/[0.06] transition-colors shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          onClick={openPicker}
          onKeyDown={handleKeyDown}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          aria-disabled={disabled}
          className={`group flex flex-col items-center justify-center text-center min-h-[104px] px-4 py-4 rounded-lg border border-dashed transition-colors ${
            disabled
              ? 'opacity-50 cursor-not-allowed bg-[#16161C] border-white/[0.08]'
              : isDragging
                ? 'cursor-pointer bg-[#E59A3C]/10 border-[#E59A3C]'
                : 'cursor-pointer bg-[#18181F] border-white/[0.14] hover:border-[#E59A3C]/60 hover:bg-[#1C1C24]'
          } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C]`}
        >
          <div className="flex items-center gap-2 text-[#D4D4DC] group-hover:text-[#F4F4F6] transition-colors">
            <Icon className="w-4 h-4 text-[#E59A3C]" aria-hidden="true" />
            <span className="text-sm font-medium">
              {isDragging ? 'Drop file here' : 'Drop file or click to browse'}
            </span>
            <Upload className="w-3.5 h-3.5 text-[#7F7F8D]" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-xs text-[#7F7F8D]">
            {kind === 'book'
              ? 'Manuscript text, ebook, or JSON chapters'
              : 'Ambient score or background music track'}
          </p>
        </div>
      )}

      {fileError && (
        <p role="alert" className="mt-2 text-xs text-[#F87171]">
          {fileError}
        </p>
      )}
    </div>
  );
}

``````

## src\components\ProductionMonitor.tsx
```tsx
import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Film,
  Headphones,
  Loader2,
  RefreshCw,
  RotateCcw,
  Settings2,
} from 'lucide-react';
import type {
  ActiveJobMeta,
  JobStatusResponse,
  JobStatusValue,
  OutputFormat,
  ProcessingMode,
  VisualStyle,
} from '../types/studio';
import { formatLanguageShort } from '../data/languages';
import { buildOutputFilename, getDownloadUrl } from '../utils/api';

interface ProductionMonitorProps {
  isSubmitting: boolean;
  activeJob: ActiveJobMeta | null;
  jobStatus: JobStatusResponse | null;
  errorMessage: string | null;
  isUnreachable: boolean;
  onRetryPoll: () => void;
  onResetJob: () => void;
  onOpenServerSettings: () => void;
  draftSummary: {
    sourceLang: string;
    targetLang: string;
    voice: string;
    mode: ProcessingMode;
    bgmDb: number;
    preview: boolean;
    outputFormat: OutputFormat;
    visualStyle: VisualStyle;
    bookName: string | null;
    bgmName: string | null;
  };
}

interface StageDescriptor {
  key: Exclude<JobStatusValue, 'failed'>;
  label: string;
  detail: string;
}

const PIPELINE_STAGES: readonly StageDescriptor[] = [
  { key: 'queued', label: 'Queued', detail: 'Job registered on FastAPI worker queue' },
  { key: 'extracting', label: 'Extracting', detail: 'Parsing book chapters and text chunks' },
  { key: 'processing', label: 'Processing', detail: 'Translating & synthesizing narrator voice' },
  { key: 'mixing', label: 'Mixing', detail: 'Ducking and mastering BGM audio bed' },
  { key: 'completed', label: 'Completed', detail: 'Output file ready for playback and download' },
];

const STAGE_ORDER: Record<JobStatusValue, number> = {
  queued: 0,
  extracting: 1,
  processing: 2,
  mixing: 3,
  completed: 4,
  failed: -1,
};

const STATUS_META: Record<
  JobStatusValue,
  { label: string; textColor: string; bgColor: string; borderColor: string }
> = {
  queued: {
    label: 'Queued',
    textColor: 'text-[#F0AD54]',
    bgColor: 'bg-[#E59A3C]/12',
    borderColor: 'border-[#E59A3C]/30',
  },
  extracting: {
    label: 'Extracting',
    textColor: 'text-[#F0AD54]',
    bgColor: 'bg-[#E59A3C]/12',
    borderColor: 'border-[#E59A3C]/30',
  },
  processing: {
    label: 'Processing',
    textColor: 'text-[#F0AD54]',
    bgColor: 'bg-[#E59A3C]/12',
    borderColor: 'border-[#E59A3C]/30',
  },
  mixing: {
    label: 'Mixing',
    textColor: 'text-[#F0AD54]',
    bgColor: 'bg-[#E59A3C]/12',
    borderColor: 'border-[#E59A3C]/30',
  },
  completed: {
    label: 'Completed',
    textColor: 'text-[#34D399]',
    bgColor: 'bg-[#10B981]/12',
    borderColor: 'border-[#10B981]/30',
  },
  failed: {
    label: 'Failed',
    textColor: 'text-[#F87171]',
    bgColor: 'bg-[#EF4444]/12',
    borderColor: 'border-[#EF4444]/30',
  },
};

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ProductionMonitor({
  isSubmitting,
  activeJob,
  jobStatus,
  errorMessage,
  isUnreachable,
  onRetryPoll,
  onResetJob,
  onOpenServerSettings,
  draftSummary,
}: ProductionMonitorProps) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isDownloading, setIsDownloading] = useState(false);

  const isRunning =
    isSubmitting ||
    (activeJob !== null &&
      !errorMessage &&
      jobStatus !== null &&
      jobStatus.status !== 'completed' &&
      jobStatus.status !== 'failed') ||
    (activeJob !== null && !errorMessage && jobStatus === null);

  useEffect(() => {
    if (!activeJob || !isRunning) {
      return;
    }
    const updateElapsed = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - activeJob.startedAt) / 1000)));
    };
    updateElapsed();
    const timer = window.setInterval(updateElapsed, 1000);
    return () => window.clearInterval(timer);
  }, [activeJob, isRunning]);

  const currentStatus: JobStatusValue = jobStatus?.status ?? 'queued';
  const currentChunks = jobStatus?.current ?? 0;
  const totalChunks = jobStatus?.total ?? 0;
  const hasKnownTotal = totalChunks > 0;
  const clampedPercent = hasKnownTotal
    ? Math.min(100, Math.max(0, Math.round((currentChunks / totalChunks) * 100)))
    : currentStatus === 'completed'
      ? 100
      : 0;

  const isVideoJob = activeJob?.outputFormat === 'video';
  const downloadUrl = activeJob ? getDownloadUrl(activeJob.apiBaseUrl, activeJob.jobId) : '';
  const downloadFilename = activeJob
    ? buildOutputFilename(
        activeJob.bookName,
        activeJob.targetLang,
        activeJob.voice,
        activeJob.outputFormat
      )
    : 'audiostory.mp3';

  const handleDownloadOutput = async () => {
    if (!downloadUrl) return;
    setIsDownloading(true);
    try {
      const response = await fetch(downloadUrl);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = downloadFilename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    } catch {
      // Fallback to direct navigation if cross-origin blob fetch is restricted
      const anchor = document.createElement('a');
      anchor.href = downloadUrl;
      anchor.download = downloadFilename;
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } finally {
      setIsDownloading(false);
    }
  };

  // 1. IDLE STATE (No active job, not submitting, no submission error)
  if (!isSubmitting && !activeJob && !errorMessage) {
    return (
      <aside className="bg-[#141418] border border-white/[0.08] rounded-xl p-6 sm:p-7 space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-[#F4F4F6]">Production Monitor</h2>
          <p className="mt-1.5 text-sm text-[#A1A1AE] leading-relaxed">
            Upload your manuscript and background score, then start generation to track chunk-by-chunk
            narration and audio mastering live.
          </p>
        </div>

        <div className="border-t border-white/[0.07] pt-5 space-y-3.5">
          <h3 className="text-xs font-medium text-[#7F7F8D]">Current Session Setup</h3>
          <dl className="space-y-2.5 text-sm">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-[#8E8E9B]">Language Pair</dt>
              <dd className="text-[#F4F4F6] font-medium text-right">
                {formatLanguageShort(draftSummary.sourceLang)} →{' '}
                {formatLanguageShort(draftSummary.targetLang)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-[#8E8E9B]">Narrator Voice</dt>
              <dd className="text-[#F4F4F6] font-medium">{draftSummary.voice}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-[#8E8E9B]">Mode</dt>
              <dd className="text-[#F4F4F6]">
                {draftSummary.mode === 'translate' ? 'Translate & Narrate' : 'Narrate Only'}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-[#8E8E9B]">Output Format</dt>
              <dd className="text-[#F4F4F6] font-medium">
                {draftSummary.outputFormat === 'video'
                  ? 'Reel Video 9:16 (.mp4)'
                  : 'Audio Story (.mp3)'}
              </dd>
            </div>
            {draftSummary.outputFormat === 'video' && (
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[#8E8E9B]">Visual Style</dt>
                <dd className="text-[#F4F4F6] text-right">{draftSummary.visualStyle}</dd>
              </div>
            )}
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-[#8E8E9B]">BGM Mix Level</dt>
              <dd className="font-mono tabular-nums text-[#F4F4F6]">{draftSummary.bgmDb} dB</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-[#8E8E9B]">Scope</dt>
              <dd className="text-[#F4F4F6]">
                {draftSummary.preview ? 'Preview (first 3 chunks)' : 'Full manuscript'}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-[#8E8E9B]">Files Attached</dt>
              <dd className="font-mono tabular-nums text-[#A1A1AE]">
                {(draftSummary.bookName ? 1 : 0) + (draftSummary.bgmName ? 1 : 0)} / 2
              </dd>
            </div>
          </dl>
        </div>

        <div className="border-t border-white/[0.07] pt-5">
          <div className="flex items-center gap-3 text-sm text-[#A1A1AE]">
            {draftSummary.outputFormat === 'video' ? (
              <>
                <Film className="w-4 h-4 text-[#E59A3C] shrink-0" aria-hidden="true" />
                <span>9:16 Reel preview and MP4 download appear here once rendering completes.</span>
              </>
            ) : (
              <>
                <Headphones className="w-4 h-4 text-[#E59A3C] shrink-0" aria-hidden="true" />
                <span>Output player and MP3 download appear here once mixing completes.</span>
              </>
            )}
          </div>
        </div>
      </aside>
    );
  }

  // 2. UPLOADING INITIAL REQUEST
  if (isSubmitting) {
    return (
      <aside className="bg-[#141418] border border-white/[0.08] rounded-xl p-6 sm:p-7 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-[#F4F4F6]">Uploading Files</h2>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#E59A3C]/12 border border-[#E59A3C]/30 text-xs font-medium text-[#F0AD54]">
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            <span>Submitting</span>
          </div>
        </div>

        <p className="text-sm text-[#A1A1AE] leading-relaxed">
          Sending manuscript and background music to the backend server. Cold starts on hosted
          instances may take a few moments to respond.
        </p>

        <div className="h-2 w-full rounded-full bg-[#22222B] overflow-hidden">
          <div className="h-full w-1/3 bg-[#E59A3C] rounded-full animate-pulse" />
        </div>
      </aside>
    );
  }

  // 3. SUBMISSION FAILED BEFORE JOB ID WAS CREATED
  if (!activeJob && errorMessage) {
    return (
      <aside className="bg-[#141418] border border-[#EF4444]/35 rounded-xl p-6 sm:p-7 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-[#F4F4F6]">Unable to Start Job</h2>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#EF4444]/12 border border-[#EF4444]/30 text-xs font-medium text-[#F87171]">
            <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Error</span>
          </div>
        </div>

        <div role="alert" className="text-sm text-[#FCA5A5] leading-relaxed">
          {errorMessage}
        </div>

        <div className="border-t border-white/[0.07] pt-4 flex flex-wrap items-center gap-3">
          {isUnreachable && (
            <button
              type="button"
              onClick={onOpenServerSettings}
              className="h-10 px-4 rounded-lg bg-[#1E1E26] hover:bg-[#272731] border border-white/[0.1] text-sm font-medium text-[#F4F4F6] inline-flex items-center gap-2 transition-colors"
            >
              <Settings2 className="w-4 h-4 text-[#E59A3C]" aria-hidden="true" />
              <span>Open Server Settings</span>
            </button>
          )}
          <button
            type="button"
            onClick={onResetJob}
            className="h-10 px-4 rounded-lg text-sm font-medium text-[#A1A1AE] hover:text-[#F4F4F6] transition-colors"
          >
            Dismiss
          </button>
        </div>
      </aside>
    );
  }

  // 4. ACTIVE, FAILED, OR COMPLETED JOB
  const statusVisual =
    errorMessage && currentStatus !== 'failed'
      ? STATUS_META.failed
      : STATUS_META[currentStatus];
  const isCompleted = currentStatus === 'completed' && !errorMessage;
  const isFailed = currentStatus === 'failed' || Boolean(errorMessage);
  const currentStageIndex = STAGE_ORDER[currentStatus];

  return (
    <aside className="bg-[#141418] border border-white/[0.08] rounded-xl p-6 sm:p-7 space-y-6">
      {/* Header + Status Badge */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-[#F4F4F6]">
            {isCompleted
              ? isVideoJob
                ? 'Reel Video Ready'
                : 'Audio Story Ready'
              : isFailed
                ? 'Production Halted'
                : 'Production In Progress'}
          </h2>
          {activeJob && (
            <p className="mt-1 text-xs font-mono text-[#7F7F8D] truncate" title={activeJob.jobId}>
              Job {activeJob.jobId}
            </p>
          )}
        </div>

        <div
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md border text-xs font-semibold whitespace-nowrap shrink-0 ${statusVisual.bgColor} ${statusVisual.borderColor} ${statusVisual.textColor}`}
        >
          {isCompleted ? (
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          ) : isFailed ? (
            <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          )}
          <span>{errorMessage && currentStatus !== 'failed' ? 'Connection Error' : statusVisual.label}</span>
        </div>
      </div>

      {/* Job metadata line (clean unboxed text) */}
      {activeJob && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#A1A1AE]">
          <span>{formatLanguageShort(activeJob.targetLang)}</span>
          <span aria-hidden="true">·</span>
          <span>Voice: {activeJob.voice}</span>
          <span aria-hidden="true">·</span>
          <span>{isVideoJob ? `Reel 9:16 (${activeJob.visualStyle})` : 'Audio (.mp3)'}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{activeJob.bgmDb} dB</span>
          {activeJob.preview && (
            <>
              <span aria-hidden="true">·</span>
              <span>Preview (3 chunks)</span>
            </>
          )}
        </div>
      )}

      {/* Visual Progress Bar */}
      <div className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2 text-sm">
          <span className="text-[#A1A1AE]">Chunk Progress</span>
          <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
            <span className="text-[#F4F4F6] font-medium">
              {hasKnownTotal
                ? `${currentChunks} / ${totalChunks} chunks`
                : isCompleted
                  ? 'All chunks complete'
                  : 'Preparing chunks…'}
            </span>
            {hasKnownTotal && (
              <span className="text-xs text-[#8E8E9B]">{clampedPercent}%</span>
            )}
          </div>
        </div>

        <div
          role="progressbar"
          aria-valuenow={hasKnownTotal ? clampedPercent : undefined}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Audio story generation progress"
          className="h-2.5 w-full rounded-full bg-[#22222B] overflow-hidden"
        >
          {isCompleted ? (
            <div className="h-full w-full bg-[#34D399] rounded-full transition-all duration-300" />
          ) : isFailed ? (
            <div
              className="h-full bg-[#F87171] rounded-full transition-all duration-300"
              style={{ width: `${Math.max(clampedPercent, 12)}%` }}
            />
          ) : hasKnownTotal ? (
            <div
              className="h-full bg-[#E59A3C] rounded-full transition-all duration-500 ease-out"
              style={{ width: `${Math.max(clampedPercent, 4)}%` }}
            />
          ) : (
            <div className="h-full w-2/5 bg-[#E59A3C]/80 rounded-full animate-pulse" />
          )}
        </div>

        {isRunning && (
          <div className="flex items-center justify-between text-xs text-[#7F7F8D]">
            <span>Polling server every 3 seconds</span>
            <span className="font-mono tabular-nums">Elapsed {formatElapsed(elapsedSec)}</span>
          </div>
        )}
      </div>

      {/* Error Message Panel */}
      {isFailed && (
        <div
          role="alert"
          className="rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 p-4 space-y-3"
        >
          <p className="text-sm font-medium text-[#FCA5A5]">
            {jobStatus?.error || errorMessage || 'The backend reported that this job failed.'}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            {isUnreachable && activeJob && (
              <button
                type="button"
                onClick={onRetryPoll}
                className="h-9 px-3.5 rounded-md bg-[#231B1D] hover:bg-[#2F2124] border border-[#EF4444]/35 text-xs font-medium text-[#FCA5A5] inline-flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry Status Check</span>
              </button>
            )}
            {isUnreachable && (
              <button
                type="button"
                onClick={onOpenServerSettings}
                className="h-9 px-3.5 rounded-md bg-[#1B1B22] hover:bg-[#24242E] border border-white/[0.1] text-xs font-medium text-[#F4F4F6] inline-flex items-center gap-1.5 transition-colors"
              >
                <Settings2 className="w-3.5 h-3.5 text-[#E59A3C]" aria-hidden="true" />
                <span>Server Settings</span>
              </button>
            )}
            <button
              type="button"
              onClick={onResetJob}
              className="h-9 px-3 rounded-md text-xs font-medium text-[#A1A1AE] hover:text-[#F4F4F6] transition-colors"
            >
              Clear Status
            </button>
          </div>
        </div>
      )}

      {/* Completed Output Player & Download */}
      {isCompleted && activeJob && (
        <div className="border-t border-white/[0.08] pt-5 space-y-4">
          <div className="rounded-lg bg-[#0F0F13] border border-white/[0.08] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs text-[#A1A1AE]">
              <span className="font-medium text-[#F4F4F6] truncate" title={activeJob.bookName}>
                {activeJob.bookName}
              </span>
              <span className="font-mono shrink-0">
                {isVideoJob ? 'MP4 Reel (9:16)' : 'MP3 Audio'}
              </span>
            </div>

            {isVideoJob ? (
              <div className="w-full max-w-[270px] mx-auto aspect-[9/16] rounded-lg overflow-hidden bg-black border border-white/[0.08]">
                <video
                  controls
                  playsInline
                  preload="metadata"
                  src={downloadUrl}
                  className="w-full h-full object-contain"
                >
                  Your browser does not support HTML5 video playback.
                </video>
              </div>
            ) : (
              <audio
                controls
                preload="metadata"
                src={downloadUrl}
                className="w-full h-11"
              >
                Your browser does not support HTML5 audio playback.
              </audio>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={handleDownloadOutput}
              disabled={isDownloading}
              className="flex-1 h-11 px-5 rounded-lg bg-[#E59A3C] hover:bg-[#EEAA54] text-[#0C0C0E] text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141418]"
            >
              {isDownloading ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {isDownloading
                  ? isVideoJob
                    ? 'Preparing MP4…'
                    : 'Preparing MP3…'
                  : isVideoJob
                    ? 'Download Reel (.mp4)'
                    : 'Download MP3'}
              </span>
            </button>

            <button
              type="button"
              onClick={onResetJob}
              className="h-11 px-4 rounded-lg bg-[#1C1C24] hover:bg-[#252530] border border-white/[0.09] text-sm font-medium text-[#D4D4DC] inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>New Story</span>
            </button>
          </div>
        </div>
      )}

      {/* Pipeline Stage Checklist */}
      <div className="border-t border-white/[0.07] pt-5">
        <h3 className="text-xs font-medium text-[#7F7F8D] mb-3.5">Pipeline Stages</h3>
        <ol className="space-y-3">
          {PIPELINE_STAGES.map((stage, idx) => {
            const isPast = isCompleted || (!isFailed && currentStageIndex > idx);
            const isCurrent = !isFailed && !isCompleted && currentStageIndex === idx;

            return (
              <li key={stage.key} className="flex items-start gap-3">
                <div className="mt-0.5 shrink-0">
                  {isPast ? (
                    <CheckCircle2 className="w-4 h-4 text-[#34D399]" aria-hidden="true" />
                  ) : isCurrent ? (
                    <Loader2 className="w-4 h-4 text-[#E59A3C] animate-spin" aria-hidden="true" />
                  ) : (
                    <span
                      className="block w-4 h-4 rounded-full border border-white/[0.16]"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <p
                    className={`text-sm font-medium leading-tight ${
                      isCurrent
                        ? 'text-[#F4F4F6]'
                        : isPast
                          ? 'text-[#D4D4DC]'
                          : 'text-[#6E6E7C]'
                    }`}
                  >
                    {stage.label}
                  </p>
                  <p className="text-xs text-[#7F7F8D] mt-0.5">{stage.detail}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </aside>
  );
}

``````

## src\components\ServerSettingsBar.tsx
```tsx
import { useState, useEffect, type FormEvent } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, Check, Server } from 'lucide-react';
import { getEnvDefaultApiUrl, normalizeApiUrl } from '../utils/api';

interface ServerSettingsBarProps {
  apiUrl: string;
  isOverridden: boolean;
  isOpen: boolean;
  onToggleOpen: () => void;
  onSaveApiUrl: (nextUrl: string) => void;
  onResetApiUrl: () => void;
  disabled?: boolean;
}

export function ServerSettingsBar({
  apiUrl,
  isOverridden,
  isOpen,
  onToggleOpen,
  onSaveApiUrl,
  onResetApiUrl,
  disabled = false,
}: ServerSettingsBarProps) {
  const [draftUrl, setDraftUrl] = useState(apiUrl);
  const [savedFeedback, setSavedFeedback] = useState(false);

  useEffect(() => {
    setDraftUrl(apiUrl);
  }, [apiUrl]);

  const envDefault = getEnvDefaultApiUrl();
  const displayTarget = apiUrl || 'Same-origin relative (/api/...)';
  const normalizedDraft = normalizeApiUrl(draftUrl);
  const hasUnsavedChanges = normalizedDraft !== apiUrl;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSaveApiUrl(draftUrl);
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 2000);
  };

  const handleReset = () => {
    onResetApiUrl();
    setSavedFeedback(false);
  };

  return (
    <section
      aria-label="Server Settings"
      className="bg-[#141418] border border-white/[0.08] rounded-xl overflow-hidden"
    >
      <button
        type="button"
        onClick={onToggleOpen}
        aria-expanded={isOpen}
        className="w-full flex items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-white/[0.02] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E59A3C]"
      >
        <div className="flex items-center gap-3 min-w-0">
          <Server className="w-4 h-4 text-[#E59A3C] shrink-0" aria-hidden="true" />
          <span className="text-sm font-semibold text-[#F4F4F6] whitespace-nowrap shrink-0">
            Server Settings
          </span>
          <span className="text-[#52525E] hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span
            className="text-xs font-mono text-[#A1A1AE] truncate hidden sm:inline"
            title={displayTarget}
          >
            {displayTarget}
          </span>
          {isOverridden && (
            <>
              <span className="text-[#52525E] hidden md:inline" aria-hidden="true">
                ·
              </span>
              <span className="text-xs text-[#E59A3C] whitespace-nowrap hidden md:inline">
                Saved override
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs font-medium text-[#A1A1AE] whitespace-nowrap shrink-0">
          <span>{isOpen ? 'Hide' : 'Configure URL'}</span>
          {isOpen ? (
            <ChevronUp className="w-4 h-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          )}
        </div>
      </button>

      {isOpen && (
        <div className="border-t border-white/[0.07] px-5 py-5 bg-[#101014]">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="backend-api-url"
                className="block text-sm font-medium text-[#F4F4F6] mb-1.5"
              >
                Backend API URL
              </label>
              <p className="text-xs text-[#A1A1AE] mb-3 leading-relaxed">
                Paste your external FastAPI or Render deployment base URL (without a trailing slash).
                Overrides <code className="font-mono text-[#D4D4DC]">VITE_API_URL</code> and persists
                locally in your browser.
              </p>

              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id="backend-api-url"
                  type="url"
                  inputMode="url"
                  value={draftUrl}
                  onChange={(e) => setDraftUrl(e.target.value)}
                  disabled={disabled}
                  placeholder="https://your-audiostory-backend.onrender.com"
                  className="flex-1 min-w-0 h-11 px-3.5 rounded-lg bg-[#18181F] border border-white/[0.1] text-sm font-mono text-[#F4F4F6] placeholder:text-[#636370] focus:outline-none focus:border-[#E59A3C] focus:ring-1 focus:ring-[#E59A3C] disabled:opacity-50 transition-colors"
                />

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="submit"
                    disabled={disabled}
                    className="h-11 px-5 rounded-lg bg-[#E59A3C] hover:bg-[#EEAA54] text-[#0C0C0E] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101014] inline-flex items-center gap-2"
                  >
                    {savedFeedback ? (
                      <>
                        <Check className="w-4 h-4" aria-hidden="true" />
                        <span>Saved</span>
                      </>
                    ) : (
                      <span>{hasUnsavedChanges ? 'Save URL' : 'Save'}</span>
                    )}
                  </button>

                  {isOverridden && (
                    <button
                      type="button"
                      onClick={handleReset}
                      disabled={disabled}
                      className="h-11 px-4 rounded-lg bg-[#1B1B22] hover:bg-[#23232C] border border-white/[0.09] text-[#D4D4DC] text-sm font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C] inline-flex items-center gap-1.5"
                      title={
                        envDefault
                          ? `Reset to VITE_API_URL (${envDefault})`
                          : 'Reset to default relative path'
                      }
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#7F7F8D]">
              <span>Active endpoints:</span>
              <code className="font-mono text-[#A1A1AE]">
                {normalizedDraft || ''}/api/create-job
              </code>
              <span aria-hidden="true">·</span>
              <code className="font-mono text-[#A1A1AE]">
                {normalizedDraft || ''}/api/status/&#123;job_id&#125;
              </code>
              <span aria-hidden="true">·</span>
              <code className="font-mono text-[#A1A1AE]">
                {normalizedDraft || ''}/api/download/&#123;job_id&#125;
              </code>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

``````

## src\data\languages.ts
```ts
import type { LanguageOption, OutputFormat, ProcessingMode, VisualStyle } from '../types/studio';

export const DEFAULT_SOURCE_LANG = 'sa';
export const DEFAULT_TARGET_LANG = 'hi';
export const DEFAULT_VOICE = 'Amit';
export const DEFAULT_BGM_DB = -24;
export const DEFAULT_PREVIEW_MODE = true;
export const DEFAULT_MODE: ProcessingMode = 'translate';
export const DEFAULT_OUTPUT_FORMAT: OutputFormat = 'audio';
export const DEFAULT_VISUAL_STYLE: VisualStyle = 'Cinematic Devotional';

export const VISUAL_STYLES: readonly VisualStyle[] = [
  'Cinematic Devotional',
  'Realistic Photography',
  'Watercolor Illustration',
  'Minimalist Modern',
] as const;

export const LANGUAGES: readonly LanguageOption[] = [
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', voices: ['Amit', 'Kavya', 'Suhani'] },
  { code: 'sa', name: 'Sanskrit', nativeName: 'संस्कृतम्', voices: ['Aryaman', 'Bharati'] },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', voices: ['Sourav', 'Ishita'] },
  { code: 'as', name: 'Assamese', nativeName: 'অসমীয়া', voices: ['Ankur', 'Prastuti'] },
  { code: 'brx', name: 'Bodo', nativeName: "बर'", voices: ['Sansuma', 'Gwrbw'] },
  { code: 'doi', name: 'Dogri', nativeName: 'डोगरी', voices: ['Sham', 'Preeti'] },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', voices: ['Parth', 'Dhara'] },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', voices: ['Adarsh', 'Deepika'] },
  { code: 'ks', name: 'Kashmiri', nativeName: 'کٲشُر', voices: ['Ishfaq', 'Zoon'] },
  { code: 'kok', name: 'Konkani', nativeName: 'कोंकणी', voices: ['Sandeep', 'Anjali'] },
  { code: 'mai', name: 'Maithili', nativeName: 'मैथिली', voices: ['Madhukar', 'Vaidehi'] },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', voices: ['Kiran', 'Lakshmi'] },
  { code: 'mni', name: 'Manipuri', nativeName: 'মৈতৈলোন্', voices: ['Chaoba', 'Thoibi'] },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', voices: ['Chinmay', 'Anagha'] },
  { code: 'ne', name: 'Nepali', nativeName: 'नेपाली', voices: ['Sagar', 'Srijana'] },
  { code: 'or', name: 'Odia', nativeName: 'ଓଡ଼ିଆ', voices: ['Akash', 'Itishree'] },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', voices: ['Manpreet', 'Kaur'] },
  { code: 'sat', name: 'Santali', nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ', voices: ['Sibu', 'Phulmani'] },
  { code: 'sd', name: 'Sindhi', nativeName: 'सिंधी', voices: ['Rano', 'Moomal'] },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', voices: ['Arun', 'Anitha'] },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', voices: ['Vamsi', 'Sravani'] },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', voices: ['Zaid', 'Saba'] },
  { code: 'en', name: 'English', voices: ['Amit', 'Kavya'] },
] as const;

export const PROCESSING_MODES: readonly { value: ProcessingMode; label: string }[] = [
  { value: 'already_translated', label: 'Already Translated — Narrate Only' },
  { value: 'translate', label: 'Translate & Narrate' },
] as const;

export function getLanguageByCode(code: string): LanguageOption {
  return LANGUAGES.find((lang) => lang.code === code) ?? LANGUAGES[0];
}

export function formatLanguageLabel(lang: LanguageOption): string {
  if (lang.nativeName) {
    return `${lang.name} (${lang.nativeName}) [${lang.code}]`;
  }
  return `${lang.name} [${lang.code}]`;
}

export function formatLanguageShort(code: string): string {
  const lang = getLanguageByCode(code);
  return lang.nativeName ? `${lang.name} (${lang.nativeName})` : lang.name;
}

``````

## src\index.css
```css
@import "tailwindcss";

@theme {
  --font-display: "Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif;
  --font-sans: "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
}

@layer base {
  html {
    color-scheme: dark;
    font-family: var(--font-sans);
    background-color: #0c0c0e;
    color: #f4f4f6;
  }

  h1, h2, h3 {
    font-family: var(--font-display);
    text-wrap: balance;
  }
}

/* Custom studio range slider for BGM volume */
input[type="range"].studio-slider {
  -webkit-appearance: none;
  appearance: none;
  background: transparent;
  cursor: pointer;
}

input[type="range"].studio-slider:focus {
  outline: none;
}

input[type="range"].studio-slider::-webkit-slider-runnable-track {
  height: 6px;
  border-radius: 9999px;
}

input[type="range"].studio-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  height: 20px;
  width: 20px;
  border-radius: 9999px;
  background-color: #f4f4f6;
  border: 2px solid #e59a3c;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
  margin-top: -7px;
  transition: transform 150ms cubic-bezier(0.16, 1, 0.3, 1), background-color 150ms ease;
}

input[type="range"].studio-slider:hover::-webkit-slider-thumb {
  transform: scale(1.08);
  background-color: #ffffff;
}

input[type="range"].studio-slider:focus-visible::-webkit-slider-thumb {
  outline: 2px solid #e59a3c;
  outline-offset: 2px;
}

input[type="range"].studio-slider::-moz-range-track {
  height: 6px;
  border-radius: 9999px;
  background: transparent;
}

input[type="range"].studio-slider::-moz-range-thumb {
  height: 20px;
  width: 20px;
  border-radius: 9999px;
  background-color: #f4f4f6;
  border: 2px solid #e59a3c;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
  transition: transform 150ms cubic-bezier(0.16, 1, 0.3, 1), background-color 150ms ease;
}

input[type="range"].studio-slider:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* Native dark styling for select option dropdowns */
select option {
  background-color: #141418;
  color: #f4f4f6;
}

``````

## src\main.tsx
```tsx
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

``````

## src\types\studio.ts
```ts
export type ProcessingMode = 'already_translated' | 'translate';

export type OutputFormat = 'audio' | 'video';

export type VisualStyle =
  | 'Cinematic Devotional'
  | 'Realistic Photography'
  | 'Watercolor Illustration'
  | 'Minimalist Modern';

export type JobStatusValue =
  | 'queued'
  | 'extracting'
  | 'processing'
  | 'mixing'
  | 'completed'
  | 'failed';

export interface LanguageOption {
  code: string;
  name: string;
  nativeName?: string;
  voices: readonly string[];
}

export interface CreateJobPayload {
  book: File;
  bgm: File;
  sourceLang: string;
  targetLang: string;
  voice: string;
  mode: ProcessingMode;
  bgmDb: number;
  preview: boolean;
  outputFormat: OutputFormat;
  visualStyle: VisualStyle;
  passcode: string;
}

export interface CreateJobResponse {
  job_id: string;
}

export interface JobStatusResponse {
  status: JobStatusValue;
  current: number;
  total: number;
  error?: string;
}

export interface ActiveJobMeta {
  jobId: string;
  apiBaseUrl: string;
  bookName: string;
  bgmName: string;
  sourceLang: string;
  targetLang: string;
  voice: string;
  mode: ProcessingMode;
  bgmDb: number;
  preview: boolean;
  outputFormat: OutputFormat;
  visualStyle: VisualStyle;
  startedAt: number;
}

``````

## src\utils\api.ts
```ts
import type {
  CreateJobPayload,
  CreateJobResponse,
  JobStatusResponse,
  JobStatusValue,
  OutputFormat,
} from '../types/studio';

const API_URL_STORAGE_KEY = 'indic_audiostory_api_url';

export class StudioApiError extends Error {
  readonly status?: number;
  readonly isNetworkError: boolean;

  constructor(message: string, options?: { status?: number; isNetworkError?: boolean }) {
    super(message);
    this.name = 'StudioApiError';
    this.status = options?.status;
    this.isNetworkError = options?.isNetworkError ?? false;
  }
}

export function normalizeApiUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, '');
}

export function getEnvDefaultApiUrl(): string {
  const envUrl = typeof import.meta.env.VITE_API_URL === 'string' ? import.meta.env.VITE_API_URL : '';
  return normalizeApiUrl(envUrl);
}

export function loadSavedApiUrl(): { url: string; isOverridden: boolean } {
  try {
    const saved = window.localStorage.getItem(API_URL_STORAGE_KEY);
    if (saved !== null) {
      return { url: normalizeApiUrl(saved), isOverridden: true };
    }
  } catch {
    // Ignore storage access errors in restricted browsing contexts
  }
  return { url: getEnvDefaultApiUrl(), isOverridden: false };
}

export function saveApiUrlOverride(rawUrl: string): string {
  const normalized = normalizeApiUrl(rawUrl);
  try {
    window.localStorage.setItem(API_URL_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage quota / security errors
  }
  return normalized;
}

export function clearApiUrlOverride(): string {
  try {
    window.localStorage.removeItem(API_URL_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  return getEnvDefaultApiUrl();
}

export function getDownloadUrl(apiBaseUrl: string, jobId: string): string {
  const base = normalizeApiUrl(apiBaseUrl);
  return `${base}/api/download/${encodeURIComponent(jobId)}`;
}

async function extractErrorMessage(response: Response): Promise<string> {
  const fallback = `Server responded with HTTP ${response.status}${response.statusText ? ` (${response.statusText})` : ''}.`;
  try {
    const text = await response.text();
    if (!text) return fallback;
    try {
      const data = JSON.parse(text) as { detail?: unknown; error?: unknown; message?: unknown };
      if (typeof data.detail === 'string' && data.detail.trim()) return data.detail;
      if (Array.isArray(data.detail) && data.detail.length > 0) {
        const first = data.detail[0] as { msg?: string; loc?: string[] };
        if (first?.msg) {
          const field = Array.isArray(first.loc) ? first.loc.join('.') : '';
          return field ? `${field}: ${first.msg}` : first.msg;
        }
      }
      if (typeof data.error === 'string' && data.error.trim()) return data.error;
      if (typeof data.message === 'string' && data.message.trim()) return data.message;
    } catch {
      return text.slice(0, 220);
    }
  } catch {
    return fallback;
  }
  return fallback;
}

function buildUnreachableMessage(apiBaseUrl: string): string {
  const target = apiBaseUrl || 'the configured API server (relative /api)';
  return `Unable to reach ${target}. Check that the Backend API URL in Server Settings is correct, CORS is enabled, and the server is awake.`;
}

export async function createAudioStoryJob(
  apiBaseUrl: string,
  payload: CreateJobPayload
): Promise<CreateJobResponse> {
  const base = normalizeApiUrl(apiBaseUrl);
  const endpoint = `${base}/api/create-job`;

  const formData = new FormData();
  formData.append('book', payload.book);
  formData.append('bgm', payload.bgm);
  formData.append('source_lang', payload.sourceLang);
  formData.append('target_lang', payload.targetLang);
  formData.append('voice', payload.voice);
  formData.append('mode', payload.mode);
  formData.append('bgm_db', String(payload.bgmDb));
  formData.append('preview', String(payload.preview));
  formData.append('output_format', payload.outputFormat);
  formData.append('visual_style', payload.visualStyle);

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'x-passcode': payload.passcode,
      },
      body: formData,
    });
  } catch {
    throw new StudioApiError(buildUnreachableMessage(base), { isNetworkError: true });
  }

  if (!response.ok) {
    const detail = await extractErrorMessage(response);
    if (response.status === 401 || response.status === 403) {
      throw new StudioApiError(`Authentication failed: ${detail}`, { status: response.status });
    }
    throw new StudioApiError(detail, { status: response.status });
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new StudioApiError('Backend returned an invalid JSON response when creating the job.', {
      status: response.status,
    });
  }

  const parsed = data as Partial<CreateJobResponse>;
  if (!parsed || typeof parsed.job_id !== 'string' || !parsed.job_id.trim()) {
    throw new StudioApiError('Backend response did not include a valid job_id.', {
      status: response.status,
    });
  }

  return { job_id: parsed.job_id.trim() };
}

const VALID_STATUSES: ReadonlySet<JobStatusValue> = new Set([
  'queued',
  'extracting',
  'processing',
  'mixing',
  'completed',
  'failed',
]);

export async function fetchJobStatus(
  apiBaseUrl: string,
  jobId: string,
  signal?: AbortSignal
): Promise<JobStatusResponse> {
  const base = normalizeApiUrl(apiBaseUrl);
  const endpoint = `${base}/api/status/${encodeURIComponent(jobId)}`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'GET',
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new StudioApiError(buildUnreachableMessage(base), { isNetworkError: true });
  }

  if (!response.ok) {
    const detail = await extractErrorMessage(response);
    throw new StudioApiError(detail, { status: response.status });
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new StudioApiError('Backend returned malformed JSON while checking job status.', {
      status: response.status,
    });
  }

  const parsed = data as Partial<JobStatusResponse>;
  const status: JobStatusValue =
    parsed.status && VALID_STATUSES.has(parsed.status) ? parsed.status : 'processing';

  return {
    status,
    current: typeof parsed.current === 'number' && Number.isFinite(parsed.current) ? parsed.current : 0,
    total: typeof parsed.total === 'number' && Number.isFinite(parsed.total) ? parsed.total : 0,
    error: typeof parsed.error === 'string' ? parsed.error : undefined,
  };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function buildOutputFilename(
  bookName: string,
  targetLang: string,
  voice: string,
  outputFormat: OutputFormat = 'audio'
): string {
  const stem = bookName
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const safeStem = stem || 'audiostory';
  if (outputFormat === 'video') {
    return `${safeStem}_${targetLang}_${voice.toLowerCase()}_reel.mp4`;
  }
  return `${safeStem}_${targetLang}_${voice.toLowerCase()}.mp3`;
}

``````

## tsconfig.json
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "experimentalDecorators": true,
    "useDefineForClassFields": false,
    "module": "ESNext",
    "types": ["vite/client"],
    "lib": [
      "ES2022",
      "DOM",
      "DOM.Iterable"
    ],
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "isolatedModules": true,
    "moduleDetection": "force",
    "allowJs": true,
    "jsx": "react-jsx",
    "paths": {
      "@/*": [
        "./*"
      ]
    },
    "allowImportingTsExtensions": true,
    "noEmit": true
  },
  "exclude": ["dist"]
}

``````

## vite.config.ts
```ts
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

``````

