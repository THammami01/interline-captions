import { describe, expect, it } from 'vitest';
import { DEFAULT_CAPTION_SETTINGS, parseCaptionSettings } from './bridge';

describe('parseCaptionSettings', () => {
  it('reads what the bridge writes', () => {
    const settings = { outputLanguage: 'fr', prefix: 'dash', streamWords: false };
    expect(parseCaptionSettings(JSON.stringify(settings))).toEqual(settings);
  });

  it('uses the defaults for values it does not know', () => {
    expect(parseCaptionSettings('{"outputLanguage":"","prefix":"stars"}')).toEqual(DEFAULT_CAPTION_SETTINGS);
    expect(parseCaptionSettings('{"outputLanguage":7,"streamWords":"no"}')).toEqual(DEFAULT_CAPTION_SETTINGS);
    expect(parseCaptionSettings('{}')).toEqual(DEFAULT_CAPTION_SETTINGS);
  });

  it('returns null while there is nothing readable', () => {
    expect(parseCaptionSettings(null)).toBeNull();
    expect(parseCaptionSettings('')).toBeNull();
    expect(parseCaptionSettings('not json')).toBeNull();
    expect(parseCaptionSettings('"en"')).toBeNull();
    expect(parseCaptionSettings('null')).toBeNull();
  });
});
