/**
 * The extension's storage is not reachable from YouTube's page, where the
 * caption hook runs. The bridge content script copies the chosen output
 * language onto <html> and fires an event whenever it changes.
 */
export const LANGUAGE_ATTRIBUTE = 'data-dualine-lang';
export const LANGUAGE_EVENT = 'dualine:language';
export const DEFAULT_OUTPUT_LANGUAGE = 'en';
