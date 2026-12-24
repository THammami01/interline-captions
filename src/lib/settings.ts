/** How many caption languages can be picked, each a line of its own. */
export const MAX_OUTPUT_LANGUAGES = 5;

/** What goes in front of each caption line: its language ("[DE] "), a dash ("- ") or nothing. */
export type PrefixStyle = 'tag' | 'dash' | 'none';
export const PREFIX_STYLES: readonly PrefixStyle[] = ['tag', 'dash', 'none'];
export const DEFAULT_PREFIX_STYLE: PrefixStyle = 'tag';

/**
 * Which way the caption lines read: as YouTube shows them (left to right,
 * unless the video's captions say otherwise), right to left, or left to right.
 */
export type TextDirection = 'default' | 'rtl' | 'ltr';
export const TEXT_DIRECTIONS: readonly TextDirection[] = ['default', 'ltr', 'rtl'];
export const DEFAULT_TEXT_DIRECTION: TextDirection = 'default';

/**
 * Auto-generated captions streamed word by word: words appear as they are
 * spoken ('appear'), or the whole line shows faded and the spoken words light
 * up, staying lit ('fill') or only the current one ('word').
 */
export type StreamStyle = 'appear' | 'fill' | 'word';
export const STREAM_STYLES: readonly StreamStyle[] = ['appear', 'fill', 'word'];
export const DEFAULT_STREAM_STYLE: StreamStyle = 'appear';

/** Where the caption box sits on the video. */
export type BoxPosition = 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';
export const BOX_POSITIONS: readonly BoxPosition[] = [
  'top-left',
  'top-center',
  'top-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
];
/** Where YouTube puts captions itself. */
export const DEFAULT_BOX_POSITION: BoxPosition = 'bottom-center';
