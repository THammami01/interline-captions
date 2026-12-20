import { browser } from 'wxt/browser';
import { DEFAULT_CAPTION_SETTINGS, DEFAULT_OUTPUT_LANGUAGE } from './bridge';
import { DEFAULT_PREFIX_STYLE, DEFAULT_SETTINGS, type MockSettings, type PrefixStyle } from './settings';

export interface StoredItem<T> {
  get(): Promise<T>;
  set(value: T): Promise<void>;
  /** Calls `listener` when the value changes in any part of the extension. */
  watch(listener: (value: T) => void): () => void;
}

/**
 * A value in the extension's local storage. When the popup is opened as a
 * plain web page (to preview its design), it falls back to localStorage.
 */
function defineItem<T>(key: string, fallback: T): StoredItem<T> {
  const area = browser?.storage?.local;
  if (!area) {
    const storageKey = `dualine:${key}`;
    return {
      async get() {
        const raw = localStorage.getItem(storageKey);
        return raw === null ? fallback : (JSON.parse(raw) as T);
      },
      async set(value) {
        localStorage.setItem(storageKey, JSON.stringify(value));
      },
      watch: () => () => {},
    };
  }

  return {
    async get() {
      const stored = await area.get(key);
      return (stored[key] as T | undefined) ?? fallback;
    },
    async set(value) {
      await area.set({ [key]: value });
    },
    watch(listener) {
      const onChanged = (changes: Record<string, { newValue?: unknown }>, areaName: string) => {
        if (areaName === 'local' && key in changes) listener((changes[key]?.newValue as T | undefined) ?? fallback);
      };
      browser.storage.onChanged.addListener(onChanged);
      return () => browser.storage.onChanged.removeListener(onChanged);
    },
  };
}

/** Which language the second caption line is in. */
export const outputLanguage = defineItem('outputLanguage', DEFAULT_OUTPUT_LANGUAGE);

/** What goes in front of each caption line. */
export const prefixStyle = defineItem<PrefixStyle>('prefixStyle', DEFAULT_PREFIX_STYLE);

/** Whether auto-generated captions appear word by word, or each line whole. */
export const streamWords = defineItem<boolean>('streamWords', DEFAULT_CAPTION_SETTINGS.streamWords);

export interface Account {
  email: string;
}

/** Mock sign-in: just the email that was "verified". */
export const account = defineItem<Account | null>('account', null);

/** Mock settings: remembered and shown in the popup, but nothing reads them. */
export const mockSettings = defineItem<MockSettings>('mockSettings', DEFAULT_SETTINGS);
