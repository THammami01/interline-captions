import {
  BOX_POSITIONS,
  DEFAULT_BOX_POSITION,
  DEFAULT_PREFIX_STYLE,
  PREFIX_STYLES,
  type BoxPosition,
  type PrefixStyle,
} from './settings';

/**
 * The extension's storage is not reachable from YouTube's page, where the
 * caption hook runs. The bridge content script writes the caption settings
 * onto <html> as JSON and fires an event whenever they change.
 */
export const SETTINGS_ATTRIBUTE = 'data-interline-settings';
export const SETTINGS_EVENT = 'interline:settings';
export const DEFAULT_OUTPUT_LANGUAGE = 'en';

/** The settings the caption hook works with. */
export interface CaptionSettings {
  /** The switch on the popup's main screen. Off, YouTube's own captions show. */
  enabled: boolean;
  /** The language of the second line. */
  outputLanguage: string;
  prefix: PrefixStyle;
  /** Auto-generated captions: word by word as they are spoken, or each line whole. */
  streamWords: boolean;
  position: BoxPosition;
  /** Interline's captions are for signed-in users; YouTube's own show otherwise. */
  signedIn: boolean;
}

export const DEFAULT_CAPTION_SETTINGS: CaptionSettings = {
  enabled: true,
  outputLanguage: DEFAULT_OUTPUT_LANGUAGE,
  prefix: DEFAULT_PREFIX_STYLE,
  streamWords: true,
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
  const { enabled, outputLanguage, prefix, streamWords, position, signedIn } = value as Record<string, unknown>;
  return {
    enabled: typeof enabled === 'boolean' ? enabled : DEFAULT_CAPTION_SETTINGS.enabled,
    outputLanguage:
      typeof outputLanguage === 'string' && outputLanguage ? outputLanguage : DEFAULT_CAPTION_SETTINGS.outputLanguage,
    prefix: PREFIX_STYLES.find((style) => style === prefix) ?? DEFAULT_CAPTION_SETTINGS.prefix,
    streamWords: typeof streamWords === 'boolean' ? streamWords : DEFAULT_CAPTION_SETTINGS.streamWords,
    position: BOX_POSITIONS.find((spot) => spot === position) ?? DEFAULT_CAPTION_SETTINGS.position,
    signedIn: signedIn === true,
  };
}
