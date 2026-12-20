import { describe, expect, it } from 'vitest';
import { DEFAULT_CAPTION_SETTINGS, parseCaptionSettings } from './bridge';

describe('parseCaptionSettings', () => {
  it('reads what the bridge writes', () => {
    const settings = {
      enabled: false,
      outputLanguage: 'fr',
      prefix: 'dash',
      streamWords: false,
      position: 'top-left',
      signedIn: true,
    };
    expect(parseCaptionSettings(JSON.stringify(settings))).toEqual(settings);
  });

  it('uses the defaults for values it does not know', () => {
    expect(parseCaptionSettings('{"outputLanguage":"","prefix":"stars"}')).toEqual(DEFAULT_CAPTION_SETTINGS);
    expect(parseCaptionSettings('{"outputLanguage":7,"streamWords":"no"}')).toEqual(DEFAULT_CAPTION_SETTINGS);
    expect(parseCaptionSettings('{"position":"middle"}')).toEqual(DEFAULT_CAPTION_SETTINGS);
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

  it('returns null while there is nothing readable', () => {
    expect(parseCaptionSettings(null)).toBeNull();
    expect(parseCaptionSettings('')).toBeNull();
    expect(parseCaptionSettings('not json')).toBeNull();
    expect(parseCaptionSettings('"en"')).toBeNull();
    expect(parseCaptionSettings('null')).toBeNull();
  });
});
