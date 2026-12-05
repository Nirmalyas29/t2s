import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Film,
  FileText,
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
  ReelTone,
  VisualStyle,
} from '../types/studio';
import { REEL_TONE_DETAILS, formatLanguageShort } from '../data/languages';
import { buildOutputFilename, buildSrtFilename, getDownloadUrl, getSrtDownloadUrl } from '../utils/api';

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
    reelTone?: ReelTone;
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
  {
    key: 'rendering_video',
    label: 'Rendering Video',
    detail: 'Rendering Video — Animating 2D scenes & transitions',
  },
  { key: 'completed', label: 'Completed', detail: 'Output file ready for playback and download' },
];

const STAGE_ORDER: Record<JobStatusValue, number> = {
  queued: 0,
  extracting: 1,
  processing: 2,
  mixing: 3,
  rendering_video: 4,
  completed: 5,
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
  rendering_video: {
    label: 'Rendering Video',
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

  const srtUrl = activeJob ? getSrtDownloadUrl(activeJob.apiBaseUrl, activeJob.jobId) : '';
  const srtFilename = activeJob ? buildSrtFilename(activeJob.bookName, activeJob.targetLang) : 'captions.srt';
  const showSrtButton = isVideoJob && jobStatus?.hasSrt === true;

  const handleDownloadSrt = async () => {
    if (!srtUrl) return;
    try {
      const response = await fetch(srtUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = srtFilename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    } catch {
      window.open(srtUrl, '_blank', 'noopener,noreferrer');
    }
  };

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
            {draftSummary.reelTone && (
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[#8E8E9B]">Tone</dt>
                <dd className="text-[#F4F4F6] font-medium text-right">{REEL_TONE_DETAILS[draftSummary.reelTone].title}</dd>
              </div>
            )}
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

            {showSrtButton && (
              <button
                type="button"
                onClick={handleDownloadSrt}
                className="h-11 px-4 rounded-lg bg-[#1C1C24] hover:bg-[#252530] border border-white/[0.09] text-sm font-medium text-[#D4D4DC] inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>Captions (.srt)</span>
              </button>
            )}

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
