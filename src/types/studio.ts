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

export interface StoryboardScene {
  id: string;
  text: string;
  caption: string;
  voice: string;
  sfx_cue: string;
  visual_prompt: string;
  image_file: string;
  image_url: string;
}

export interface SavedProject {
  id: string;
  title: string;
  updatedAt: number;
  draftId: string;
  scriptText: string;
  scenes: StoryboardScene[];
  targetLang: string;
  voice: string;
  reelTone: ReelTone;
  visualStyle: VisualStyle;
  aspectRatio: AspectRatio;
  captionStyle: CaptionStyle;
  outputFormat: OutputFormat;
  bgmPreset: string;
  bgmDb: number;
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
  hasSrt?: boolean;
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
