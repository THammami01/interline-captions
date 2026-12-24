/**
 * The interface's words in the browser's language. Chrome picks the
 * translation from public/_locales by the browser's UI language, falling back
 * to English for a language or message it doesn't have; there is no setting.
 */
import { browser } from 'wxt/browser';
import english from '@@/public/_locales/en/messages.json';

export type MessageKey = keyof typeof english;
type Messages = Partial<Record<MessageKey, { message: string }>>;

/** Languages written right to left, by their primary subtag. */
const RTL_LANGUAGES = new Set(['ar', 'fa', 'he', 'iw', 'ur', 'ps', 'sd', 'ug', 'yi', 'dv']);

/**
 * Set when the popup is opened as a plain web page (a design preview), where
 * Chrome's i18n isn't available: the messages to show instead.
 */
let preview: Messages | null = null;

export function setPreviewMessages(messages: Messages): void {
  preview = messages;
}

function chromeMessage(key: MessageKey): string {
  try {
    return browser?.i18n?.getMessage?.(key) ?? '';
  } catch {
    return '';
  }
}

/** The message `key` in the interface language, with `{name}` placeholders filled from `values`. */
export function t(key: MessageKey, values: Record<string, string | number> = {}): string {
  const text = preview?.[key]?.message || chromeMessage(key) || english[key].message;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match));
}

/**
 * The language the interface shows, as a BCP 47 tag such as "pt-BR": the
 * translation Chrome picked, which is English when it has none for the
 * browser's language. Each messages.json names its own locale under "locale".
 */
export function uiLanguage(): string {
  return t('locale').replace('_', '-');
}

export function isRtlLanguage(language: string): boolean {
  return RTL_LANGUAGES.has(language.toLowerCase().split(/[-_]/)[0] ?? '');
}

/** Marks `element`'s language and direction, so text and layout follow the interface language. */
export function applyUiLanguage(element: HTMLElement): void {
  const language = uiLanguage();
  element.lang = language;
  element.dir = isRtlLanguage(language) ? 'rtl' : 'ltr';
}
