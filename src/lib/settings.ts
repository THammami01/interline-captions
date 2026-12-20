/** How many caption languages can be picked, each a line of its own. */
export const MAX_OUTPUT_LANGUAGES = 5;

/** What goes in front of each caption line: its language ("[DE] "), a dash ("- ") or nothing. */
export type PrefixStyle = 'tag' | 'dash' | 'none';
export const PREFIX_STYLES: readonly PrefixStyle[] = ['tag', 'dash', 'none'];
export const DEFAULT_PREFIX_STYLE: PrefixStyle = 'tag';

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
