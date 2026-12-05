import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  FileText,
  Film,
  Headphones,
  Loader2,
  RefreshCw,
  RotateCcw,
  Settings2,
  Sparkles,
} from 'lucide-react';
import type {
  ActiveJobMeta,
  JobStatusResponse,
  JobStatusValue,
  AspectRatio,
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
    aspectRatio?: AspectRatio;
    bookName: string | null;
    bgmName: string | null;
  };
}

type ActiveStage = Exclude<JobStatusValue, 'failed'>;

const CARD = 'bg-[#141418] border border-white/[0.08] rounded-2xl shadow-[0_1px_0_rgba(255,255,255,0.03)_inset]';
const BTN_SECONDARY =
  'h-11 px-4 rounded-lg bg-[#1C1C24] hover:bg-[#252530] border border-white/[0.09] text-sm font-medium text-[#D4D4DC] inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C]';

const STAGE_LABELS: Record<ActiveStage, string> = {
  queued: 'In line',
  extracting: 'Reading your script',
  processing: 'Narrating',
  mixing: 'Mixing audio',
  rendering_video: 'Animating your Reel',
  completed: 'Ready',
};

function stageList(isVideo: boolean): ActiveStage[] {
  return isVideo
    ? ['queued', 'extracting', 'processing', 'mixing', 'rendering_video', 'completed']
    : ['queued', 'extracting', 'processing', 'mixing', 'completed'];
}

function stageDetail(stage: ActiveStage, current: number, total: number): string {
  switch (stage) {
    case 'queued':
      return 'Your job is registered and about to start.';
    case 'extracting':
      return 'Splitting the script into short parts.';
    case 'processing':
      return total > 0
        ? `Part ${Math.min(Math.max(current, 1), total)} of ${total}: translating and recording the voice.`
        : 'Translating and recording the voice.';
    case 'mixing':
      return 'Blending the music and sound effects under the voice.';
    case 'rendering_video':
      return 'Drawing scenes, adding camera moves and captions. This is the longest step.';
    case 'completed':
      return 'Your file is ready to play and download.';
  }
}

/** Overall progress, so the bar moves through every stage instead of only the narration step. */
function overallPercent(status: JobStatusValue, current: number, total: number, isVideo: boolean): number {
  const frac = total > 0 ? Math.min(1, Math.max(0, (current - 1) / total)) : 0;
  switch (status) {
    case 'queued':
      return 3;
    case 'extracting':
      return 6;
    case 'processing':
      return isVideo ? Math.round(8 + 52 * frac) : Math.round(10 + 72 * frac);
    case 'mixing':
      return isVideo ? 66 : 90;
    case 'rendering_video':
      return 76;
    case 'completed':
      return 100;
    case 'failed':
      return 0;
  }
}

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function humanizeCue(cue: string): string {
  const text = cue.replace(/_/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Turns raw backend / network errors into something a non-technical user can act on. */
function friendlyError(raw: string | null | undefined): { title: string; hint: string } {
  const text = (raw ?? '').toLowerCase();
  if (text.includes('no longer on the server')) {
    return { title: 'This job is no longer on the server', hint: 'The server restarted or went to sleep. Please start a new story.' };
  }
  if (text.includes('authentication') || text.includes('passcode')) {
    return { title: 'The team passcode was not accepted', hint: 'Check the passcode and try again.' };
  }
  if (text.includes('unable to reach') || text.includes('failed to fetch') || text.includes('network')) {
    return { title: 'We could not reach the server', hint: 'It may still be waking up. Wait a minute, then retry, or check the server address in Settings.' };
  }
  if (text.includes('name or service not known') || text.includes('connecterror') || text.includes('timed out') || text.includes('timeout')) {
    return { title: 'A voice or translation service did not respond', hint: 'This is usually temporary. Please try again in a moment.' };
  }
  if (text.includes('unsupported format')) {
    return { title: 'That script format is not supported', hint: 'Use a .json, .txt, .pdf or .epub file.' };
  }
  if (text.includes('ffmpeg') || text.includes('non-zero exit')) {
    return { title: 'The video could not be rendered', hint: 'Try a shorter script or Preview mode, or create an audio story instead.' };
  }
  return { title: 'Something went wrong while creating your story', hint: 'Please try again. If it keeps happening, share the details below with your team.' };
}

function SummaryRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-[#8E8E9B]">{label}</dt>
      <dd className="text-[#F4F4F6] font-medium text-right">{children}</dd>
    </div>
  );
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
  const [lastActiveStage, setLastActiveStage] = useState<ActiveStage | null>(null);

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

  useEffect(() => {
    if (jobStatus && jobStatus.status !== 'failed') {
      setLastActiveStage(jobStatus.status);
    }
  }, [jobStatus]);

  useEffect(() => {
    if (!activeJob) setLastActiveStage(null);
  }, [activeJob]);

  const currentStatus: JobStatusValue = jobStatus?.status ?? 'queued';
  const currentChunks = jobStatus?.current ?? 0;
  const totalChunks = jobStatus?.total ?? 0;

  const isVideoJob = activeJob ? activeJob.outputFormat === 'video' : draftSummary.outputFormat === 'video';
  const downloadUrl = activeJob ? getDownloadUrl(activeJob.apiBaseUrl, activeJob.jobId) : '';
  const downloadFilename = activeJob
    ? buildOutputFilename(activeJob.bookName, activeJob.targetLang, activeJob.voice, activeJob.outputFormat)
    : 'audiostory.mp3';
  const srtUrl = activeJob ? getSrtDownloadUrl(activeJob.apiBaseUrl, activeJob.jobId) : '';
  const srtFilename = activeJob ? buildSrtFilename(activeJob.bookName, activeJob.targetLang) : 'captions.srt';
  const showSrtButton = isVideoJob && jobStatus?.hasSrt === true;

  const saveBlob = (blob: Blob, filename: string) => {
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  };

  const handleDownloadSrt = async () => {
    if (!srtUrl) return;
    try {
      const response = await fetch(srtUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      saveBlob(await response.blob(), srtFilename);
    } catch {
      window.open(srtUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handleDownloadOutput = async () => {
    if (!downloadUrl) return;
    setIsDownloading(true);
    try {
      const response = await fetch(downloadUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      saveBlob(await response.blob(), downloadFilename);
    } catch {
      // Fallback to direct navigation if a cross-origin blob fetch is restricted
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

  // 1. IDLE: nothing running yet
  if (!isSubmitting && !activeJob && !errorMessage) {
    return (
      <aside className={`${CARD} p-6 sm:p-7 space-y-6`}>
        <div className="flex items-start gap-3.5">
          <span className="w-10 h-10 rounded-xl bg-[#E59A3C]/12 border border-[#E59A3C]/30 inline-flex items-center justify-center shrink-0">
            {draftSummary.outputFormat === 'video' ? (
              <Film className="w-5 h-5 text-[#E59A3C]" aria-hidden="true" />
            ) : (
              <Headphones className="w-5 h-5 text-[#E59A3C]" aria-hidden="true" />
            )}
          </span>
          <div>
            <h2 className="text-lg font-semibold text-[#F4F4F6]">Your result appears here</h2>
            <p className="mt-1 text-sm text-[#A1A1AE] leading-relaxed">
              Fill in the steps on the left, then start. You will see live progress here, and the finished{' '}
              {draftSummary.outputFormat === 'video' ? 'Reel' : 'audio story'} can be played and downloaded.
            </p>
          </div>
        </div>

        <div className="border-t border-white/[0.07] pt-5 space-y-3.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7F7F8D]">Your setup</h3>
          <dl className="space-y-2.5 text-sm">
            <SummaryRow label="Narration">
              {formatLanguageShort(draftSummary.targetLang)} · {draftSummary.voice}
            </SummaryRow>
            <SummaryRow label="Task">
              {draftSummary.mode === 'translate' ? 'Translate & narrate' : 'Narrate only'}
            </SummaryRow>
            <SummaryRow label="Output">
              {draftSummary.outputFormat === 'video' ? 'Animated Reel (.mp4)' : 'Audio story (.mp3)'}
            </SummaryRow>
            {draftSummary.reelTone && (
              <SummaryRow label="Tone">{REEL_TONE_DETAILS[draftSummary.reelTone].title}</SummaryRow>
            )}
            {draftSummary.outputFormat === 'video' && <SummaryRow label="Visual style">{draftSummary.visualStyle}</SummaryRow>}
            <SummaryRow label="Music volume">
              <span className="font-mono tabular-nums">{draftSummary.bgmDb} dB</span>
            </SummaryRow>
            <SummaryRow label="Length">{draftSummary.preview ? 'Preview (first 3 parts)' : 'Full script'}</SummaryRow>
            <SummaryRow label="Files added">
              <span className="font-mono tabular-nums">{(draftSummary.bookName ? 1 : 0) + (draftSummary.bgmName ? 1 : 0)} of 2</span>
            </SummaryRow>
          </dl>
        </div>
      </aside>
    );
  }

  // 2. UPLOADING
  if (isSubmitting) {
    return (
      <aside className={`${CARD} p-6 sm:p-7 space-y-5`}>
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-[#F4F4F6]">Uploading your files</h2>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E59A3C]/12 border border-[#E59A3C]/30 text-xs font-medium text-[#F0AD54]">
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            <span>Sending</span>
          </div>
        </div>
        <p className="text-sm text-[#A1A1AE] leading-relaxed">
          Sending your script and music to the server. If it has been idle, it may take up to a minute to wake up. Please keep this tab open.
        </p>
        <div className="h-2 w-full rounded-full bg-[#22222B] overflow-hidden">
          <div className="h-full w-1/3 bg-[#E59A3C] rounded-full animate-pulse" />
        </div>
      </aside>
    );
  }

  // 3. FAILED BEFORE A JOB EXISTED
  if (!activeJob && errorMessage) {
    const friendly = friendlyError(errorMessage);
    return (
      <aside className={`${CARD} !border-[#EF4444]/35 p-6 sm:p-7 space-y-5`}>
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[#F87171] mt-0.5 shrink-0" aria-hidden="true" />
          <div role="alert" className="space-y-1.5">
            <h2 className="text-lg font-semibold text-[#F4F4F6]">{friendly.title}</h2>
            <p className="text-sm text-[#A1A1AE] leading-relaxed">{friendly.hint}</p>
          </div>
        </div>
        <details className="text-xs text-[#8E8E9B]">
          <summary className="cursor-pointer select-none hover:text-[#D4D4DC]">Technical details</summary>
          <p className="mt-2 font-mono break-words text-[#FCA5A5]">{errorMessage}</p>
        </details>
        <div className="border-t border-white/[0.07] pt-4 flex flex-wrap items-center gap-3">
          {isUnreachable && (
            <button type="button" onClick={onOpenServerSettings} className={BTN_SECONDARY}>
              <Settings2 className="w-4 h-4 text-[#E59A3C]" aria-hidden="true" />
              <span>Server settings</span>
            </button>
          )}
          <button type="button" onClick={onResetJob} className="h-11 px-4 rounded-lg text-sm font-medium text-[#A1A1AE] hover:text-[#F4F4F6] transition-colors">
            Dismiss
          </button>
        </div>
      </aside>
    );
  }

  // 4. ACTIVE / COMPLETED / FAILED JOB
  const isCompleted = currentStatus === 'completed' && !errorMessage;
  const isFailed = currentStatus === 'failed' || Boolean(errorMessage);
  const stages = stageList(isVideoJob);
  const activeStageForList: ActiveStage = isFailed ? (lastActiveStage ?? 'queued') : (currentStatus as ActiveStage);
  const currentStageIndex = Math.max(0, stages.indexOf(activeStageForList));
  const percent = isCompleted
    ? 100
    : isFailed
      ? (lastActiveStage ? overallPercent(lastActiveStage, currentChunks, totalChunks, isVideoJob) : 0)
      : overallPercent(currentStatus, currentChunks, totalChunks, isVideoJob);
  const friendly = friendlyError(jobStatus?.error || errorMessage);
  const slowStart = isRunning && (currentStatus === 'queued' || jobStatus === null) && elapsedSec >= 20;
  const sfxCues = Array.from(new Set(jobStatus?.sfxUsed ?? []));

  const title = isCompleted
    ? isVideoJob
      ? 'Your Reel is ready'
      : 'Your audio story is ready'
    : isFailed
      ? 'We hit a problem'
      : isVideoJob
        ? 'Creating your Reel'
        : 'Creating your audio story';

  const pill = isCompleted
    ? { text: 'Ready', cls: 'bg-[#10B981]/12 border-[#10B981]/30 text-[#34D399]' }
    : isFailed
      ? { text: errorMessage && currentStatus !== 'failed' ? 'Connection issue' : 'Failed', cls: 'bg-[#EF4444]/12 border-[#EF4444]/30 text-[#F87171]' }
      : { text: 'In progress', cls: 'bg-[#E59A3C]/12 border-[#E59A3C]/30 text-[#F0AD54]' };

  return (
    <aside className={`${CARD} p-6 sm:p-7 space-y-6`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-semibold text-[#F4F4F6] leading-snug">{title}</h2>
          {activeJob && (
            <p className="mt-1 text-xs text-[#7F7F8D] truncate">
              {formatLanguageShort(activeJob.targetLang)} · {activeJob.voice} ·{' '}
              {isVideoJob ? 'Animated Reel' : 'Audio story'}
              {activeJob.preview ? ' · Preview' : ''}
            </p>
          )}
        </div>
        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 ${pill.cls}`}>
          {isCompleted ? (
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          ) : isFailed ? (
            <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          )}
          <span>{pill.text}</span>
        </div>
      </div>

      {/* Progress */}
      <div className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2 text-sm">
          <span className="text-[#D4D4DC] font-medium">
            {isCompleted ? 'All done' : isFailed ? (lastActiveStage ? `Stopped at: ${STAGE_LABELS[lastActiveStage]}` : 'Stopped') : STAGE_LABELS[currentStatus as ActiveStage]}
          </span>
          <span className="font-mono tabular-nums text-xs text-[#8E8E9B]">{percent}%</span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={isVideoJob ? 'Reel creation progress' : 'Audio story creation progress'}
          className="h-2.5 w-full rounded-full bg-[#22222B] overflow-hidden"
        >
          <div
            className={`h-full rounded-full transition-all duration-700 ease-out ${
              isCompleted ? 'bg-[#34D399]' : isFailed ? 'bg-[#F87171]' : 'bg-gradient-to-r from-[#E59A3C] to-[#F2B25C]'
            } ${isRunning && currentStatus === 'rendering_video' ? 'animate-pulse' : ''}`}
            style={{ width: `${Math.max(percent, 3)}%` }}
          />
        </div>
        {isRunning && (
          <div className="flex items-center justify-between text-xs text-[#7F7F8D]">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3 h-3" aria-hidden="true" />
              Updates automatically. Keep this tab open.
            </span>
            <span className="font-mono tabular-nums">{formatElapsed(elapsedSec)}</span>
          </div>
        )}
        {slowStart && (
          <p className="text-xs text-[#F0AD54] bg-[#E59A3C]/10 border border-[#E59A3C]/25 rounded-lg px-3 py-2 leading-relaxed">
            The server may be waking up after being idle. This can take up to a minute, and your job will start by itself.
          </p>
        )}
      </div>

      {/* Failure */}
      {isFailed && (
        <div role="alert" className="rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 p-4 space-y-3">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#FCA5A5]">{friendly.title}</p>
            <p className="text-sm text-[#E8B4B4] leading-relaxed">{friendly.hint}</p>
          </div>
          {(jobStatus?.error || errorMessage) && (
            <details className="text-xs text-[#C98A8A]">
              <summary className="cursor-pointer select-none hover:text-[#FCA5A5]">Technical details</summary>
              <p className="mt-2 font-mono break-words">{jobStatus?.error || errorMessage}</p>
            </details>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            {isUnreachable && activeJob && (
              <button type="button" onClick={onRetryPoll} className="h-9 px-3.5 rounded-md bg-[#231B1D] hover:bg-[#2F2124] border border-[#EF4444]/35 text-xs font-medium text-[#FCA5A5] inline-flex items-center gap-1.5 transition-colors">
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Check again</span>
              </button>
            )}
            {isUnreachable && (
              <button type="button" onClick={onOpenServerSettings} className="h-9 px-3.5 rounded-md bg-[#1B1B22] hover:bg-[#24242E] border border-white/[0.1] text-xs font-medium text-[#F4F4F6] inline-flex items-center gap-1.5 transition-colors">
                <Settings2 className="w-3.5 h-3.5 text-[#E59A3C]" aria-hidden="true" />
                <span>Server settings</span>
              </button>
            )}
            <button type="button" onClick={onResetJob} className="h-9 px-3.5 rounded-md bg-[#E59A3C] hover:bg-[#EEAA54] text-xs font-semibold text-[#0C0C0E] inline-flex items-center gap-1.5 transition-colors">
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Start over</span>
            </button>
          </div>
        </div>
      )}

      {/* Result */}
      {isCompleted && (
        <div className="space-y-4">
          {isVideoJob ? (
            <div
              className={`w-full mx-auto rounded-xl overflow-hidden bg-black border border-white/[0.08] ${
                activeJob?.aspectRatio === '16:9'
                  ? 'aspect-video max-w-full'
                  : activeJob?.aspectRatio === '1:1'
                    ? 'aspect-square max-w-[320px]'
                    : 'aspect-[9/16] max-w-[270px]'
              }`}
            >
              <video controls playsInline preload="metadata" src={downloadUrl} className="w-full h-full object-contain">
                Your browser does not support HTML5 video playback.
              </video>
            </div>
          ) : (
            <div className="rounded-xl bg-[#101014] border border-white/[0.08] p-4">
              <audio controls preload="metadata" src={downloadUrl} className="w-full h-11">
                Your browser does not support HTML5 audio playback.
              </audio>
            </div>
          )}

          {sfxCues.length > 0 && (
            <p className="flex items-start gap-2 text-xs text-[#A1A1AE] leading-relaxed">
              <Sparkles className="w-3.5 h-3.5 text-[#E59A3C] mt-0.5 shrink-0" aria-hidden="true" />
              <span>Sound effects added: {sfxCues.map(humanizeCue).join(' · ')}</span>
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={handleDownloadOutput}
              disabled={isDownloading}
              className="flex-1 h-11 px-5 rounded-lg bg-[#E59A3C] hover:bg-[#EEAA54] text-[#0C0C0E] text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141418]"
            >
              {isDownloading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Download className="w-4 h-4" aria-hidden="true" />}
              <span>{isDownloading ? 'Preparing download…' : isVideoJob ? 'Download Reel (.mp4)' : 'Download audio (.mp3)'}</span>
            </button>
            {showSrtButton && (
              <button type="button" onClick={handleDownloadSrt} className={BTN_SECONDARY}>
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>Captions (.srt)</span>
              </button>
            )}
            <button type="button" onClick={onResetJob} className={BTN_SECONDARY}>
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>New story</span>
            </button>
          </div>
        </div>
      )}

      {/* Steps */}
      <div className="border-t border-white/[0.07] pt-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7F7F8D] mb-3.5">What is happening</h3>
        <ol className="space-y-3.5">
          {stages.map((stage, idx) => {
            const isPast = isCompleted || idx < currentStageIndex;
            const isCurrent = !isCompleted && idx === currentStageIndex;
            const isStopped = isFailed && isCurrent && lastActiveStage !== null;
            return (
              <li key={stage} className="flex items-start gap-3">
                <div className="mt-0.5 shrink-0">
                  {isPast ? (
                    <CheckCircle2 className="w-4 h-4 text-[#34D399]" aria-hidden="true" />
                  ) : isStopped ? (
                    <AlertCircle className="w-4 h-4 text-[#F87171]" aria-hidden="true" />
                  ) : isCurrent ? (
                    <Loader2 className="w-4 h-4 text-[#E59A3C] animate-spin" aria-hidden="true" />
                  ) : (
                    <Circle className="w-4 h-4 text-[#4A4A56]" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className={`text-sm font-medium leading-tight ${isCurrent ? 'text-[#F4F4F6]' : isPast ? 'text-[#D4D4DC]' : 'text-[#6E6E7C]'}`}>
                    {STAGE_LABELS[stage]}
                  </p>
                  {(isCurrent || isPast) && (
                    <p className="text-xs text-[#7F7F8D] mt-0.5 leading-relaxed">
                      {stageDetail(stage, currentChunks, totalChunks)}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </aside>
  );
}
