export type ProcessingMode = 'already_translated' | 'translate';

export type OutputFormat = 'audio' | 'video';

export type VideoEngine = 'ffmpeg' | 'gemini_omni';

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
  speaker?: 'A' | 'B';
  emotion?: string;
  intensity?: number;
  pitch_st?: number;
  duration_sec?: number;
  character?: string;
  character_gender?: 'male' | 'female' | 'nonbinary' | 'unknown';
  auto_timing?: boolean;
  eq_filter?: string;
}

export interface SoundtrackCue {
  id: string;
  start: string;
  end: string;
  track: string;
  kind: 'bgm' | 'sfx';
  volume_db: number;
}

export interface SavedProject {
  id: string;
  title: string;
  updatedAt: number;
  draftId: string;
  scriptText: string;
  scenes: StoryboardScene[];
  soundtrackCues?: SoundtrackCue[];
  targetLang: string;
  voice: string;
  reelTone: ReelTone;
  visualStyle: VisualStyle;
  aspectRatio: AspectRatio;
  captionStyle: CaptionStyle;
  outputFormat: OutputFormat;
  bgmPreset: string;
  bgmDb: number;
  videoEngine?: VideoEngine;
}

export interface CreateJobPayload {
  book?: File | null;
  scriptText?: string;
  bgm?: File | null;
  bgmPreset?: string;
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
  soundtrackCues?: SoundtrackCue[];
  quotesOnlySrt?: boolean;
  videoEngine?: VideoEngine;
  passcode: string;
}

export interface CreateJobResponse {
  job_id: string;
  draft_id?: string;
}

export interface JobStatusResponse {
  status: JobStatusValue;
  current: number;
  total: number;
  error?: string;
  hasSrt?: boolean;
  hasAudio?: boolean;
  hasVoice?: boolean;
  sfxUsed?: string[];
  draftId?: string;
  scenes?: StoryboardScene[];
  scriptText?: string;
  etaSeconds?: number;
  videoWarnings?: string[];
  plannedSceneCount?: number;
  targetDurationSec?: number;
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
