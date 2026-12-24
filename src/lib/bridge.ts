import {
  BOX_POSITIONS,
  DEFAULT_BOX_POSITION,
  DEFAULT_PREFIX_STYLE,
  DEFAULT_STREAM_STYLE,
  DEFAULT_TEXT_DIRECTION,
  MAX_OUTPUT_LANGUAGES,
  PREFIX_STYLES,
  STREAM_STYLES,
  TEXT_DIRECTIONS,
  type BoxPosition,
  type PrefixStyle,
  type StreamStyle,
  type TextDirection,
} from './settings';

/**
 * The extension's storage is not reachable from YouTube's page, where the
 * caption hook runs. The bridge content script writes the caption settings
 * onto <html> as JSON and fires an event whenever they change.
 */
export const SETTINGS_ATTRIBUTE = 'data-interline-settings';
export const SETTINGS_EVENT = 'interline:settings';
export const DEFAULT_OUTPUT_LANGUAGES: readonly string[] = ['en'];

/** The settings the caption hook works with. */
export interface CaptionSettings {
  /** The switch on the popup's main screen. Off, YouTube's own captions show. */
  enabled: boolean;
  /** The caption languages, in the order their lines show; never empty. */
  outputLanguages: readonly string[];
  /**
   * Also show the language YouTube's CC menu shows (the video's own, or one
   * picked under Auto-translate), last, when it isn't one of them.
   */
  showCcLanguage: boolean;
  prefix: PrefixStyle;
  direction: TextDirection;
  /** Auto-generated captions: word by word as they are spoken, or each line whole. */
  streamWords: boolean;
  /** How streamed words show: appearing one by one, or lighting up in a line shown whole. */
  streamStyle: StreamStyle;
  position: BoxPosition;
  /** Interline's captions are for signed-in users; YouTube's own show otherwise. */
  signedIn: boolean;
}

export const DEFAULT_CAPTION_SETTINGS: CaptionSettings = {
  enabled: true,
  outputLanguages: DEFAULT_OUTPUT_LANGUAGES,
  showCcLanguage: true,
  prefix: DEFAULT_PREFIX_STYLE,
  direction: DEFAULT_TEXT_DIRECTION,
  streamWords: true,
  streamStyle: DEFAULT_STREAM_STYLE,
  position: DEFAULT_BOX_POSITION,
  signedIn: false,
};

/**
 * The settings the bridge wrote, with defaults for anything missing or unknown;
 * null while there is nothing readable. The page can change the attribute too,
 * so nothing in it is trusted.
 */
export function parseCaptionSettings(raw: string | null): CaptionSettings | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const { enabled, outputLanguages, showCcLanguage, prefix, direction, streamWords, streamStyle, position, signedIn } =
    value as Record<string, unknown>;
  return {
    enabled: typeof enabled === 'boolean' ? enabled : DEFAULT_CAPTION_SETTINGS.enabled,
    outputLanguages: cleanLanguages(outputLanguages),
    showCcLanguage: typeof showCcLanguage === 'boolean' ? showCcLanguage : DEFAULT_CAPTION_SETTINGS.showCcLanguage,
    prefix: PREFIX_STYLES.find((style) => style === prefix) ?? DEFAULT_CAPTION_SETTINGS.prefix,
    direction: TEXT_DIRECTIONS.find((value) => value === direction) ?? DEFAULT_CAPTION_SETTINGS.direction,
    streamWords: typeof streamWords === 'boolean' ? streamWords : DEFAULT_CAPTION_SETTINGS.streamWords,
    streamStyle: STREAM_STYLES.find((style) => style === streamStyle) ?? DEFAULT_CAPTION_SETTINGS.streamStyle,
    position: BOX_POSITIONS.find((spot) => spot === position) ?? DEFAULT_CAPTION_SETTINGS.position,
    signedIn: signedIn === true,
  };
}

/**
 * The language codes in `value`, in order, without blanks or repeats and at
 * most MAX_OUTPUT_LANGUAGES of them; the default when none are left.
 */
export function cleanLanguages(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return DEFAULT_OUTPUT_LANGUAGES;
  const codes = value.filter((code): code is string => typeof code === 'string' && code.trim() !== '');
  const unique = [...new Set(codes)].slice(0, MAX_OUTPUT_LANGUAGES);
  return unique.length > 0 ? unique : DEFAULT_OUTPUT_LANGUAGES;
}
