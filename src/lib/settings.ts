/** What goes in front of each caption line: its language ("[DE] "), a dash ("- ") or nothing. */
export type PrefixStyle = 'tag' | 'dash' | 'none';
export const PREFIX_STYLES: readonly PrefixStyle[] = ['tag', 'dash', 'none'];
export const DEFAULT_PREFIX_STYLE: PrefixStyle = 'tag';

export type BoxPosition = 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';

export interface TextStyle {
  size: number;
  weight: number;
  color: string;
}

export interface CaptionBox {
  position: BoxPosition;
  background: string;
  borderRadius: number;
  padding: number;
  horizontalMargin: number;
}

/** The settings screen's mock-ups: stored, never applied. */
export interface MockSettings {
  showCaptions: boolean;
  showOriginal: boolean;
  translationNotes: boolean;
  original: TextStyle;
  translated: TextStyle;
  box: CaptionBox;
}

export const TEXT_COLORS = ['#ffffff', '#b4b4b4', '#fbe74d', '#75fbfd', '#c4fd6d', '#f19bc6'];
export const BOX_BACKGROUNDS = ['#141414', '#404040', '#666666', '#23263c', '#ffffff'];
export const BOX_POSITIONS: BoxPosition[] = ['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'];

export const DEFAULT_SETTINGS: MockSettings = {
  showCaptions: true,
  showOriginal: true,
  translationNotes: false,
  original: { size: 1, weight: 400, color: '#ffffff' },
  translated: { size: 1, weight: 500, color: '#ffffff' },
  box: { position: 'bottom-center', background: '#141414', borderRadius: 10, padding: 8, horizontalMargin: 10 },
};
