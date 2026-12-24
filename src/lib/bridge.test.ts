import { describe, expect, it } from 'vitest';
import { DEFAULT_CAPTION_SETTINGS, parseCaptionSettings } from './bridge';

describe('parseCaptionSettings', () => {
  it('reads what the bridge writes', () => {
    const settings = {
      enabled: false,
      outputLanguages: ['fr', 'de'],
      showCcLanguage: false,
      prefix: 'dash',
      direction: 'rtl',
      streamWords: false,
      streamStyle: 'fill',
      position: 'top-left',
      signedIn: true,
    };
    expect(parseCaptionSettings(JSON.stringify(settings))).toEqual(settings);
  });

  it('uses the defaults for values it does not know', () => {
    expect(parseCaptionSettings('{"outputLanguages":[],"prefix":"stars"}')).toEqual(DEFAULT_CAPTION_SETTINGS);
    expect(parseCaptionSettings('{"outputLanguages":"fr","streamWords":"no"}')).toEqual(DEFAULT_CAPTION_SETTINGS);
    expect(parseCaptionSettings('{"outputLanguages":[7,""],"showCcLanguage":1}')).toEqual(DEFAULT_CAPTION_SETTINGS);
    expect(parseCaptionSettings('{"position":"middle"}')).toEqual(DEFAULT_CAPTION_SETTINGS);
    expect(parseCaptionSettings('{"direction":"up"}')).toEqual(DEFAULT_CAPTION_SETTINGS);
    expect(parseCaptionSettings('{"streamStyle":"glow"}')).toEqual(DEFAULT_CAPTION_SETTINGS);
    expect(parseCaptionSettings('{"enabled":"off"}')).toEqual(DEFAULT_CAPTION_SETTINGS);
    expect(parseCaptionSettings('{}')).toEqual(DEFAULT_CAPTION_SETTINGS);
  });

  it('counts as signed in only when the bridge says so', () => {
    expect(DEFAULT_CAPTION_SETTINGS.signedIn).toBe(false);
    expect(parseCaptionSettings('{"signedIn":"yes"}')?.signedIn).toBe(false);
    expect(parseCaptionSettings('{"signedIn":1}')?.signedIn).toBe(false);
    expect(parseCaptionSettings('{"signedIn":true}')?.signedIn).toBe(true);
  });

  it('is on unless switched off', () => {
    expect(DEFAULT_CAPTION_SETTINGS.enabled).toBe(true);
    expect(parseCaptionSettings('{"enabled":0}')?.enabled).toBe(true);
    expect(parseCaptionSettings('{"enabled":false}')?.enabled).toBe(false);
  });

  it('keeps the languages in order, each once, at most five', () => {
    const languages = (list: unknown[]) => parseCaptionSettings(JSON.stringify({ outputLanguages: list }))?.outputLanguages;
    expect(languages(['de', 'en'])).toEqual(['de', 'en']);
    expect(languages(['de', '', 3, 'de', 'en'])).toEqual(['de', 'en']);
    expect(languages(['a', 'b', 'c', 'd', 'e', 'f'])).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it("shows the CC menu's language unless told not to", () => {
    expect(DEFAULT_CAPTION_SETTINGS.showCcLanguage).toBe(true);
    expect(parseCaptionSettings('{"showCcLanguage":false}')?.showCcLanguage).toBe(false);
  });

  it('returns null while there is nothing readable', () => {
    expect(parseCaptionSettings(null)).toBeNull();
    expect(parseCaptionSettings('')).toBeNull();
    expect(parseCaptionSettings('not json')).toBeNull();
    expect(parseCaptionSettings('"en"')).toBeNull();
    expect(parseCaptionSettings('null')).toBeNull();
  });
});
