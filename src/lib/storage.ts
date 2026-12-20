import { browser } from 'wxt/browser';
import { DEFAULT_CAPTION_SETTINGS, DEFAULT_OUTPUT_LANGUAGE } from './bridge';
import {
  DEFAULT_BOX_POSITION,
  DEFAULT_PREFIX_STYLE,
  DEFAULT_SETTINGS,
  type BoxPosition,
  type MockSettings,
  type PrefixStyle,
} from './settings';

export interface StoredItem<T> {
  get(): Promise<T>;
  set(value: T): Promise<void>;
  /** Calls `listener` when the value changes in any part of the extension. */
  watch(listener: (value: T) => void): () => void;
}

/**
 * Local storage keeps a value until it is changed; session storage only until
 * the browser closes, and only the popup and background can use it.
 */
type AreaName = 'local' | 'session';

/**
 * A value in the extension's storage. When the popup is opened as a plain web
 * page (to preview its design), it falls back to the page's own storage.
 */
function defineItem<T>(key: string, fallback: T, areaName: AreaName = 'local'): StoredItem<T> {
  const area = browser?.storage?.[areaName];
  if (!area) {
    const page = areaName === 'session' ? sessionStorage : localStorage;
    const storageKey = `dualine:${key}`;
    return {
      async get() {
        const raw = page.getItem(storageKey);
        return raw === null ? fallback : (JSON.parse(raw) as T);
      },
      async set(value) {
        page.setItem(storageKey, JSON.stringify(value));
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
      const onChanged = (changes: Record<string, { newValue?: unknown }>, changedArea: string) => {
        if (changedArea === areaName && key in changes) listener((changes[key]?.newValue as T | undefined) ?? fallback);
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

/** Where the caption box sits on the video. */
export const captionPosition = defineItem<BoxPosition>('captionPosition', DEFAULT_BOX_POSITION);

export interface Account {
  email: string;
}

/** Who is signed in. Dual captions only show while someone is. */
export const account = defineItem<Account | null>('account', null);

export interface PendingSignIn {
  /** Where the code was sent. */
  email: string;
  /** When, in ms since the epoch. */
  sentAt: number;
}

/**
 * A code that was sent and not yet entered. The popup closes when the user
 * goes to read their email; this lets it reopen at the code.
 */
export const pendingSignIn = defineItem<PendingSignIn | null>('pendingSignIn', null, 'session');

/** Set when the sign-in button on a video opened the popup, so it starts at the sign-in form. */
export const signInRequested = defineItem<boolean>('signInRequested', false, 'session');

/** Mock settings: remembered and shown in the popup, but nothing reads them. */
export const mockSettings = defineItem<MockSettings>('mockSettings', DEFAULT_SETTINGS);
