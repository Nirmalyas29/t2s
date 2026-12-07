import type {
  CreateJobPayload,
  CreateJobResponse,
  JobStatusResponse,
  JobStatusValue,
  OutputFormat,
  VideoEngine,
  SoundtrackCue,
  StoryboardScene,
} from '../types/studio';

const API_URL_STORAGE_KEY = 'indic_audiostory_api_url';
const DEFAULT_API_URL = 'https://txttosph-1.onrender.com';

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
  return normalizeApiUrl(envUrl || DEFAULT_API_URL);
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

export function getSrtDownloadUrl(apiBaseUrl: string, jobId: string): string {
  const base = normalizeApiUrl(apiBaseUrl);
  return `${base}/api/download-srt/${encodeURIComponent(jobId)}`;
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
  if (payload.book) {
    formData.append('book', payload.book);
  }
  if (payload.scriptText && payload.scriptText.trim()) {
    formData.append('script_text', payload.scriptText.trim());
  }
  if (payload.bgm) {
    formData.append('bgm', payload.bgm);
  }
  if (payload.bgmPreset) {
    formData.append('bgm_preset', payload.bgmPreset);
  }
  formData.append('source_lang', payload.sourceLang);
  formData.append('target_lang', payload.targetLang);
  formData.append('voice', payload.voice);
  formData.append('mode', payload.mode);
  formData.append('bgm_db', String(payload.bgmDb));
  formData.append('preview', String(payload.preview));
  formData.append('output_format', payload.outputFormat);
  formData.append('visual_style', payload.visualStyle);
  formData.append('reel_tone', payload.reelTone);
  if (payload.enableSfx !== undefined) formData.append('enable_sfx', String(payload.enableSfx));
  if (payload.burnSubtitles !== undefined) formData.append('burn_subtitles', String(payload.burnSubtitles));
  if (payload.aspectRatio) formData.append('aspect_ratio', payload.aspectRatio);
  if (payload.captionStyle) formData.append('caption_style', payload.captionStyle);
  if (payload.soundtrackCues && payload.soundtrackCues.length > 0) {
    formData.append('soundtrack_cues_json', JSON.stringify(payload.soundtrackCues));
  }
  if (payload.quotesOnlySrt !== undefined) {
    formData.append('quotes_only_srt', String(payload.quotesOnlySrt));
  }
  if (payload.videoEngine) formData.append('video_engine', payload.videoEngine);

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
  'rendering_video',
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
    if (response.status === 404) {
      // The backend keeps jobs in memory, so a restart or a free-tier sleep wipes them.
      throw new StudioApiError(
        'This job is no longer on the server (it may have restarted or gone to sleep). Please start a new story.',
        { status: 404 }
      );
    }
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

  const parsed = data as Partial<JobStatusResponse> & {
    has_srt?: unknown;
    has_audio?: unknown;
    has_voice?: unknown;
    sfx_used?: unknown;
    draft_id?: unknown;
    scenes?: unknown;
    script_text?: unknown;
    eta_seconds?: unknown;
    video_warnings?: unknown;
    planned_scene_count?: unknown;
    target_duration_sec?: unknown;
  };
  const status: JobStatusValue =
    parsed.status && VALID_STATUSES.has(parsed.status) ? parsed.status : 'processing';

  return {
    status,
    current: typeof parsed.current === 'number' && Number.isFinite(parsed.current) ? parsed.current : 0,
    total: typeof parsed.total === 'number' && Number.isFinite(parsed.total) ? parsed.total : 0,
    error: typeof parsed.error === 'string' ? parsed.error : undefined,
    hasSrt: parsed.has_srt === true,
    hasAudio: parsed.has_audio === true,
    hasVoice: parsed.has_voice === true,
    sfxUsed: Array.isArray(parsed.sfx_used)
      ? parsed.sfx_used.filter((c): c is string => typeof c === 'string')
      : undefined,
    draftId: typeof parsed.draft_id === 'string' ? parsed.draft_id : undefined,
    scenes: Array.isArray(parsed.scenes) ? (parsed.scenes as StoryboardScene[]) : undefined,
    scriptText: typeof parsed.script_text === 'string' ? parsed.script_text : undefined,
    etaSeconds: typeof parsed.eta_seconds === 'number' && Number.isFinite(parsed.eta_seconds) ? parsed.eta_seconds : undefined,
    videoWarnings: Array.isArray(parsed.video_warnings)
      ? parsed.video_warnings.filter((warning): warning is string => typeof warning === 'string')
      : undefined,
    plannedSceneCount: typeof parsed.planned_scene_count === 'number' ? parsed.planned_scene_count : undefined,
    targetDurationSec: typeof parsed.target_duration_sec === 'number' ? parsed.target_duration_sec : undefined,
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

export function buildSrtFilename(bookName: string, targetLang: string): string {
  const stem = bookName
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `${stem || 'audiostory'}_${targetLang}_captions.srt`;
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

export async function generateAiScript(
  apiBaseUrl: string,
  params: {
    idea: string;
    targetLang: string;
    reelTone: string;
    durationSec: number;
    passcode: string;
  }
): Promise<string> {
  const base = normalizeApiUrl(apiBaseUrl);
  const endpoint = `${base}/api/generate-script`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-passcode': params.passcode,
      },
      body: JSON.stringify({
        idea: params.idea,
        target_lang: params.targetLang,
        reel_tone: params.reelTone,
        duration_sec: params.durationSec,
      }),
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

  const data = (await response.json()) as { script?: string };
  if (!data?.script || typeof data.script !== 'string') {
    throw new StudioApiError('Backend did not return a valid script.', { status: response.status });
  }
  return data.script.trim();
}

export function getBgmPreviewUrl(apiBaseUrl: string, presetId: string): string {
  const base = normalizeApiUrl(apiBaseUrl);
  return `${base}/api/bgm-preview/${encodeURIComponent(presetId)}`;
}

export function resolveSceneImageUrl(apiBaseUrl: string, imageUrl: string): string {
  if (!imageUrl) return '';
  if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) return imageUrl;
  const base = normalizeApiUrl(apiBaseUrl);
  return `${base}${imageUrl.startsWith('/') ? '' : '/'}${imageUrl}`;
}

export async function previewNarratorVoice(
  apiBaseUrl: string,
  params: { voice: string; targetLang: string; passcode: string }
): Promise<string> {
  const base = normalizeApiUrl(apiBaseUrl);
  const res = await fetch(`${base}/api/preview-voice`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-passcode': params.passcode,
    },
    body: JSON.stringify({ voice: params.voice, target_lang: params.targetLang }),
  });
  if (!res.ok) {
    throw new StudioApiError(await extractErrorMessage(res), { status: res.status });
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function draftStoryboard(
  apiBaseUrl: string,
  params: {
    scriptText: string;
    targetLang: string;
    voice: string;
    mode: string;
    reelTone: string;
    visualStyle: string;
    aspectRatio: string;
    enableSfx: boolean;
    preview: boolean;
    passcode: string;
  }
): Promise<{ job_id: string; draft_id: string }> {
  const base = normalizeApiUrl(apiBaseUrl);
  let res: Response;
  try {
    res = await fetch(`${base}/api/draft-storyboard`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-passcode': params.passcode,
      },
      body: JSON.stringify({
        script_text: params.scriptText,
        target_lang: params.targetLang,
        voice: params.voice,
        mode: params.mode,
        reel_tone: params.reelTone,
        visual_style: params.visualStyle,
        aspect_ratio: params.aspectRatio,
        enable_sfx: params.enableSfx,
        preview: params.preview,
      }),
    });
  } catch {
    throw new StudioApiError(buildUnreachableMessage(base), { isNetworkError: true });
  }
  if (!res.ok) {
    throw new StudioApiError(await extractErrorMessage(res), { status: res.status });
  }
  return (await res.json()) as { job_id: string; draft_id: string };
}

export async function regenerateSceneVisual(
  apiBaseUrl: string,
  params: { draftId: string; prompt: string; aspectRatio: string; passcode: string }
): Promise<{ image_file: string; image_url: string }> {
  const base = normalizeApiUrl(apiBaseUrl);
  const res = await fetch(`${base}/api/regenerate-scene-image`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-passcode': params.passcode,
    },
    body: JSON.stringify({
      draft_id: params.draftId,
      prompt: params.prompt,
      aspect_ratio: params.aspectRatio,
    }),
  });
  if (!res.ok) {
    throw new StudioApiError(await extractErrorMessage(res), { status: res.status });
  }
  return (await res.json()) as { image_file: string; image_url: string };
}

export async function renderStoryboardJob(
  apiBaseUrl: string,
  params: {
    scenes: StoryboardScene[];
    targetLang: string;
    bgmPreset: string;
    bgmFile?: File | null;
    bgmDb: number;
    outputFormat: OutputFormat;
    reelTone: string;
    enableSfx: boolean;
    burnSubtitles: boolean;
    aspectRatio: string;
    captionStyle: string;
    soundtrackCues?: SoundtrackCue[];
    quotesOnlySrt?: boolean;
    enableLipsync?: boolean;
    videoEngine?: VideoEngine;
    passcode: string;
  }
): Promise<CreateJobResponse> {
  const base = normalizeApiUrl(apiBaseUrl);
  const formData = new FormData();
  formData.append('scenes_json', JSON.stringify(params.scenes));
  formData.append('target_lang', params.targetLang);
  formData.append('bgm_preset', params.bgmPreset);
  if (params.bgmFile) {
    formData.append('bgm', params.bgmFile);
  }
  formData.append('bgm_db', String(params.bgmDb));
  formData.append('output_format', params.outputFormat);
  formData.append('reel_tone', params.reelTone);
  formData.append('enable_sfx', String(params.enableSfx));
  formData.append('burn_subtitles', String(params.burnSubtitles));
  formData.append('aspect_ratio', params.aspectRatio);
  formData.append('caption_style', params.captionStyle);
  if (params.soundtrackCues && params.soundtrackCues.length > 0) {
    formData.append('soundtrack_cues_json', JSON.stringify(params.soundtrackCues));
  }
  if (params.quotesOnlySrt !== undefined) {
    formData.append('quotes_only_srt', String(params.quotesOnlySrt));
  }
  if (params.enableLipsync !== undefined) {
    formData.append('enable_lipsync', String(params.enableLipsync));
  }
  if (params.videoEngine) formData.append('video_engine', params.videoEngine);

  let res: Response;
  try {
    res = await fetch(`${base}/api/render-storyboard`, {
      method: 'POST',
      headers: { 'x-passcode': params.passcode },
      body: formData,
    });
  } catch {
    throw new StudioApiError(buildUnreachableMessage(base), { isNetworkError: true });
  }
  if (!res.ok) {
    throw new StudioApiError(await extractErrorMessage(res), { status: res.status });
  }
  return (await res.json()) as CreateJobResponse;
}

export function getMixedAudioDownloadUrl(apiBaseUrl: string, jobId: string): string {
  const base = normalizeApiUrl(apiBaseUrl);
  return `${base}/api/download-audio/${encodeURIComponent(jobId)}`;
}

export function getVoiceDownloadUrl(apiBaseUrl: string, jobId: string): string {
  const base = normalizeApiUrl(apiBaseUrl);
  return `${base}/api/download-voice/${encodeURIComponent(jobId)}`;
}

export function getSfxPreviewUrl(apiBaseUrl: string, cue: string): string {
  const base = normalizeApiUrl(apiBaseUrl);
  return `${base}/api/sfx-preview/${encodeURIComponent(cue)}`;
}

export function extractQuotedDialogues(text: string): string {
  if (!text) return '';
  const matches: string[] = [];
  const regex = /["“]([^"”]+)["”]/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const cleaned = m[1].trim();
    if (cleaned) matches.push(cleaned);
  }
  return matches.join(' ');
}

export async function autoDraftScenes(
  apiBaseUrl: string,
  params: {
    idea: string;
    numScenes: number | null;
    durationSec: number | null;
    targetLang: string;
    reelTone: string;
    visualStyle: string;
    aspectRatio: string;
    enableSfx: boolean;
    passcode: string;
  }
): Promise<{ job_id: string; draft_id: string }> {
  const base = normalizeApiUrl(apiBaseUrl);
  let res: Response;
  try {
    res = await fetch(`${base}/api/auto-draft-scenes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-passcode': params.passcode,
      },
      body: JSON.stringify({
        idea: params.idea,
        num_scenes: params.numScenes,
        duration_sec: params.durationSec,
        target_lang: params.targetLang,
        reel_tone: params.reelTone,
        visual_style: params.visualStyle,
        aspect_ratio: params.aspectRatio,
        enable_sfx: params.enableSfx,
      }),
    });
  } catch {
    throw new StudioApiError(buildUnreachableMessage(base), { isNetworkError: true });
  }
  if (!res.ok) {
    throw new StudioApiError(await extractErrorMessage(res), { status: res.status });
  }
  return (await res.json()) as { job_id: string; draft_id: string };
}
