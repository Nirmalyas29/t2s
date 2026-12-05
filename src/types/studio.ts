export type ProcessingMode = 'already_translated' | 'translate';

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
  startedAt: number;
}
