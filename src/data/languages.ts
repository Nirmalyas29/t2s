import type { AspectRatio, CaptionStyle, LanguageOption, OutputFormat, ProcessingMode, ReelTone, VisualStyle } from '../types/studio';

export const DEFAULT_SOURCE_LANG = 'sa';
export const DEFAULT_TARGET_LANG = 'hi';
export const DEFAULT_VOICE = 'Amit';
export const DEFAULT_BGM_DB = -24;
export const DEFAULT_PREVIEW_MODE = true;
export const DEFAULT_MODE: ProcessingMode = 'translate';
export const DEFAULT_OUTPUT_FORMAT: OutputFormat = 'audio';
export const DEFAULT_VISUAL_STYLE: VisualStyle = '2D Indian Cartoon';

export const VISUAL_STYLES: readonly VisualStyle[] = [
  '2D Indian Cartoon',
  'Vibrant Comic Strip',
  'Playful Flat Vector',
  'Warm Storybook 2D',
  'Mythological 2D Art',
] as const;

export const DEFAULT_REEL_TONE: ReelTone = 'comedy';

export const REEL_TONES: readonly { value: ReelTone; label: string }[] = [
  { value: 'comedy', label: 'Comedy / Skit (Snappy & Witty)' },
  { value: 'solo', label: 'Solo Storytelling (Warm & Relatable)' },
  { value: 'motivational', label: 'Motivational (Bold & Inspiring)' },
  { value: 'sales', label: 'Sales / Promo (Crisp & High-Energy)' },
  { value: 'devotional', label: 'Devotional (Calm & Serene)' },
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

export interface ReelToneDetail {
  title: string;
  blurb: string;
  traits: readonly string[];
  /** Devotional reels never use sound effects (the backend enforces this). */
  allowsSfx: boolean;
}

export const REEL_TONE_DETAILS: Record<ReelTone, ReelToneDetail> = {
  comedy: {
    title: 'Comedy / Skit',
    blurb: 'Snappy, witty delivery with punchline timing.',
    traits: ['Fast pacing', 'Energetic camera', 'Meme sound effects'],
    allowsSfx: true,
  },
  solo: {
    title: 'Solo Storytelling',
    blurb: 'Warm, relatable, talks straight to the viewer.',
    traits: ['Natural pacing', 'Smooth camera', 'Light sound effects'],
    allowsSfx: true,
  },
  motivational: {
    title: 'Motivational',
    blurb: 'Bold, confident and inspiring with clear emphasis.',
    traits: ['Confident pacing', 'Dynamic camera', 'Win & hype sounds'],
    allowsSfx: true,
  },
  sales: {
    title: 'Sales / Promo',
    blurb: 'Crisp, high-energy and persuasive.',
    traits: ['Quick cuts', 'Punchy camera', 'Hype sound effects'],
    allowsSfx: true,
  },
  devotional: {
    title: 'Devotional',
    blurb: 'Calm, serene and respectful narration.',
    traits: ['Slow pacing', 'Gentle camera', 'No sound effects'],
    allowsSfx: false,
  },
};

export const DEFAULT_ASPECT_RATIO: AspectRatio = '9:16';

export const ASPECT_RATIOS: readonly { value: AspectRatio; label: string; hint: string }[] = [
  { value: '9:16', label: '9:16 Vertical', hint: 'Reels & Shorts' },
  { value: '16:9', label: '16:9 Widescreen', hint: 'YouTube' },
  { value: '1:1', label: '1:1 Square', hint: 'Feed Posts' },
] as const;

export const DEFAULT_CAPTION_STYLE: CaptionStyle = 'yellow_pop';

export const CAPTION_STYLES: readonly { value: CaptionStyle; label: string }[] = [
  { value: 'yellow_pop', label: 'Yellow Pop' },
  { value: 'white_box', label: 'White Box' },
  { value: 'neon_cyan', label: 'Neon Cyan' },
  { value: 'minimal_clean', label: 'Minimal Clean' },
] as const;

export const BGM_PRESETS: readonly { id: string; label: string; mood: string }[] = [
  { id: 'upbeat_comedy', label: 'Upbeat Comedy', mood: 'Playful, bouncy rhythm' },
  { id: 'suspense_drama', label: 'Suspense Microdrama', mood: 'Tense cinematic pulse for twists' },
  { id: 'warm_story', label: 'Warm Storytelling', mood: 'Gentle, cozy acoustic pad' },
  { id: 'inspiring_rise', label: 'Inspiring Rise', mood: 'Uplifting motivational swell' },
  { id: 'lofi_chill', label: 'Lo-Fi Chill', mood: 'Smooth, relaxed lo-fi hum' },
  { id: 'serene_devotional', label: 'Serene Devotional', mood: 'Calm tanpura-style drone' },
  { id: 'none', label: 'No Background Music', mood: 'Voice & SFX only' },
] as const;

export const SFX_OPTIONS: readonly { value: string; label: string }[] = [
  { value: 'none', label: 'No SFX' },
  { value: 'what_meme', label: 'What?! (Meme Twist)' },
  { value: 'ki_kore', label: 'Ki Kore?! (Blunder)' },
  { value: 'yeah_boy', label: 'Yeah Boy (Win / Hype)' },
  { value: 'outro_laugh_adult', label: 'Outro Laugh (Meme)' },
  { value: 'vine_boom', label: 'Vine Boom' },
  { value: 'rimshot', label: 'Rimshot (Punchline)' },
  { value: 'shock', label: 'Shock' },
  { value: 'bruh', label: 'Bruh' },
  { value: 'applause', label: 'Applause' },
  { value: 'wow', label: 'Wow' },
  { value: 'pop', label: 'Pop' },
] as const;

export const EMOTION_OPTIONS: readonly { value: string; label: string }[] = [
  { value: 'neutral', label: 'Neutral' },
  { value: 'happy', label: 'Happy' },
  { value: 'excited', label: 'Excited' },
  { value: 'angry', label: 'Angry' },
  { value: 'sad', label: 'Sad' },
  { value: 'surprised', label: 'Surprised' },
  { value: 'sarcastic', label: 'Sarcastic' },
  { value: 'scared', label: 'Scared' },
  { value: 'whisper', label: 'Whisper' },
  { value: 'laughing', label: 'Laughing' },
  { value: 'confused', label: 'Confused' },
  { value: 'proud', label: 'Proud' },
] as const;

export const INTENSITY_OPTIONS: readonly { value: number; label: string }[] = [
  { value: 1, label: 'Subtle' },
  { value: 2, label: 'Normal' },
  { value: 3, label: 'Strong' },
] as const;
