import { describe, expect, it } from 'vitest';
import { LANGUAGES } from './languages';

describe('LANGUAGES', () => {
  it("lists every language YouTube's auto-translate offers, once", () => {
    expect(LANGUAGES).toHaveLength(156);
    expect(new Set(LANGUAGES.map((language) => language.code)).size).toBe(LANGUAGES.length);
    expect(LANGUAGES.every(({ code, name }) => /^[a-z]{2,3}(-[A-Za-z]+)?$/.test(code) && name.trim() === name && name)).toBe(true);
  });

  it('includes the default and the codes YouTube spells its own way', () => {
    const codes = LANGUAGES.map((language) => language.code);
    expect(codes).toEqual(expect.arrayContaining(['en', 'de', 'iw', 'zh-Hans', 'zh-Hant', 'pt-PT', 'fil']));
  });
});
