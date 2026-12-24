import { describe, expect, it } from 'vitest';
import { isRtlLanguage, t, uiLanguage } from './i18n';
import { localizeLanguages } from './languages';

type Messages = Record<string, { message: string }>;
const files = import.meta.glob<Messages>('../../public/_locales/*/messages.json', { eager: true, import: 'default' });
const byLocale = Object.fromEntries(
  Object.entries(files).map(([path, messages]) => [path.split('/').at(-2)!, messages]),
);
const read = (locale: string): Messages => byLocale[locale]!;
const english = read('en');
const locales: string[] = Object.keys(byLocale).filter((name) => name !== 'en');
const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

describe('translations', () => {
  it('covers the major languages', () => {
    expect(locales.length).toBeGreaterThanOrEqual(20);
  });

  it.each(locales)('%s has every message, with the same placeholders', (locale) => {
    const messages = read(locale);
    expect(Object.keys(messages).sort()).toEqual(Object.keys(english).sort());
    for (const [key, { message }] of Object.entries(english)) {
      const translated = messages[key]!.message;
      expect(translated.trim(), `${locale}.${key}`).not.toBe('');
      expect(placeholders(translated), `${locale}.${key}`).toEqual(placeholders(message));
      // Chrome reads "$" as the start of one of its own placeholders.
      expect(translated, `${locale}.${key}`).not.toContain('$');
    }
    expect(messages.locale!.message).toBe(locale);
  });
});

describe('t', () => {
  it('fills placeholders, in English outside the extension', () => {
    expect(t('languageNumber', { n: 2 })).toBe('Language 2');
    expect(t('resendIn', { s: 42 })).toBe('Resend code in 42s');
    expect(uiLanguage()).toBe('en');
  });

  it('knows which languages read right to left', () => {
    expect(isRtlLanguage('ar')).toBe(true);
    expect(isRtlLanguage('he-IL')).toBe(true);
    expect(isRtlLanguage('pt_BR')).toBe(false);
  });
});

describe('localizeLanguages', () => {
  it('names languages in the interface language, in its order', () => {
    const list = localizeLanguages(
      [
        { code: 'de', name: 'German' },
        { code: 'iw', name: 'Hebrew' },
        { code: 'en', name: 'English' },
      ],
      'fr',
    );
    expect(list.map((language) => language.name)).toEqual(['Allemand', 'Anglais', 'Hébreu']);
    expect(list.map((language) => language.code)).toEqual(['de', 'en', 'iw']);
  });
});
