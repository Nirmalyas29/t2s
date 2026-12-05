export type ProcessingMode = 'already_translated' | 'translate';

export type OutputFormat = 'audio' | 'video';

export type AspectRatio = '9:16' | '16:9' | '1:1';

export type CaptionStyle = 'yellow_pop' | 'white_box' | 'neon_cyan' | 'minimal_clean';

export type VisualStyle =
  | '2D Indian Cartoon'
  | 'Vibrant Comic Strip'
  | 'Playful Flat Vector'
  | 'Warm Storybook 2D'
  | 'Mythological 2D Art';

export type ReelTone =
  | 'comedy'
  | 'solo'
  | 'motivational'
  | 'sales'
  | 'devotional';

export type JobStatusValue =
  | 'queued'
  | 'extracting'
  | 'processing'
  | 'mixing'
  | 'rendering_video'
  | 'completed'
  | 'failed';

export interface LanguageOption {
  code: string;
  name: string;
  nativeName?: string;
  voices: readonly string[];
}

export interface CreateJobPayload {
  book?: File | null;
  scriptText?: string;
  bgm: File;
  sourceLang: string;
  targetLang: string;
  voice: string;
  mode: ProcessingMode;
  bgmDb: number;
  preview: boolean;
  outputFormat: OutputFormat;
  visualStyle: VisualStyle;
  reelTone: ReelTone;
  enableSfx?: boolean;
  burnSubtitles?: boolean;
  aspectRatio?: AspectRatio;
  captionStyle?: CaptionStyle;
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
  /** True once the backend has written the Hinglish .srt captions (GET /api/download-srt/{job_id}). */
  hasSrt?: boolean;
  /** Sound-effect cues the backend placed in the mix, e.g. ["laugh", "vine_boom"]. */
  sfxUsed?: string[];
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
  reelTone?: ReelTone;
  aspectRatio?: AspectRatio;
  captionStyle?: CaptionStyle;
  startedAt: number;
}
