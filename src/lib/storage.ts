import { browser } from 'wxt/browser';
import { DEFAULT_CAPTION_SETTINGS, DEFAULT_OUTPUT_LANGUAGES } from './bridge';
import {
  DEFAULT_BOX_POSITION,
  DEFAULT_PREFIX_STYLE,
  DEFAULT_STREAM_STYLE,
  DEFAULT_TEXT_DIRECTION,
  type BoxPosition,
  type PrefixStyle,
  type StreamStyle,
  type TextDirection,
} from './settings';

export interface StoredItem<T> {
  readonly key: string;
  readonly areaName: AreaName;
  /** What the item reads as while nothing is stored. */
  readonly fallback: T;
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

/** When the popup is opened as a plain web page (to preview its design), the page's own storage stands in. */
function previewStorage(areaName: AreaName): Storage {
  return areaName === 'session' ? sessionStorage : localStorage;
}

const previewKey = (key: string) => `interline:${key}`;

/** A value in the extension's storage. */
function defineItem<T>(key: string, fallback: T, areaName: AreaName = 'local'): StoredItem<T> {
  const area = browser?.storage?.[areaName];
  if (!area) {
    const page = previewStorage(areaName);
    return {
      key,
      areaName,
      fallback,
      async get() {
        const raw = page.getItem(previewKey(key));
        return raw === null ? fallback : (JSON.parse(raw) as T);
      },
      async set(value) {
        page.setItem(previewKey(key), JSON.stringify(value));
      },
      watch: () => () => {},
    };
  }

  return {
    key,
    areaName,
    fallback,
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

/**
 * Puts items back to their defaults in one write, so the YouTube tabs that
 * follow them reload their captions once rather than once per item.
 */
export async function resetItems(items: readonly StoredItem<unknown>[]): Promise<void> {
  for (const areaName of ['local', 'session'] as const) {
    const keys = items.filter((item) => item.areaName === areaName).map((item) => item.key);
    if (keys.length === 0) continue;
    const area = browser?.storage?.[areaName];
    if (area) await area.remove(keys);
    else for (const key of keys) previewStorage(areaName).removeItem(previewKey(key));
  }
}

/** Whether Interline is on. Off, YouTube's captions show unchanged and videos get no sign-in button. */
export const enabled = defineItem<boolean>('enabled', DEFAULT_CAPTION_SETTINGS.enabled);

/** The caption languages, in the order their lines show. */
export const outputLanguages = defineItem<readonly string[]>('outputLanguages', DEFAULT_OUTPUT_LANGUAGES);

/**
 * Whether the language YouTube's CC menu shows (the video's own, or one picked
 * under Auto-translate) gets a line too, last, when it isn't one of the caption languages.
 */
export const showCcLanguage = defineItem<boolean>('showCcLanguage', DEFAULT_CAPTION_SETTINGS.showCcLanguage);

/** What goes in front of each caption line. */
export const prefixStyle = defineItem<PrefixStyle>('prefixStyle', DEFAULT_PREFIX_STYLE);

/** Which way the caption lines read. */
export const textDirection = defineItem<TextDirection>('textDirection', DEFAULT_TEXT_DIRECTION);

/** Whether auto-generated captions appear word by word, or each line whole. */
export const streamWords = defineItem<boolean>('streamWords', DEFAULT_CAPTION_SETTINGS.streamWords);

/** How streamed words show: appearing one by one, or lighting up in a line shown whole. */
export const streamStyle = defineItem<StreamStyle>('streamStyle', DEFAULT_STREAM_STYLE);

/** Where the caption box sits on the video. */
export const captionPosition = defineItem<BoxPosition>('captionPosition', DEFAULT_BOX_POSITION);

export interface Account {
  email: string;
}

/** Who is signed in. Interline's captions only show while someone is. */
export const account = defineItem<Account | null>('account', null);

export interface PendingSignIn {
  /** Where the code was sent. */
  email: string;
  /** When, in ms since the epoch. */
  sentAt: number;
  /** "Email me about updates" was ticked: saved on the account once the code checks out. */
  emailUpdates?: boolean;
}

/**
 * A code that was sent and not yet entered. The popup closes when the user
 * goes to read their email; this lets it reopen at the code.
 */
export const pendingSignIn = defineItem<PendingSignIn | null>('pendingSignIn', null, 'session');

/** Set when the sign-in button on a video opened the popup, so it starts at the sign-in form. */
export const signInRequested = defineItem<boolean>('signInRequested', false, 'session');

/** Set when Google sign-in didn't work, so the popup can say so when it opens. */
export const googleSignInFailed = defineItem<boolean>('googleSignInFailed', false, 'session');

/** Earlier versions kept a single caption language, under this key. */
const LEGACY_OUTPUT_LANGUAGE = 'outputLanguage';

/** Moves what earlier versions stored to where this one reads it. Run when the extension is updated. */
export async function migrateStorage(): Promise<void> {
  const area = browser?.storage?.local;
  if (!area) return;
  const stored = await area.get([LEGACY_OUTPUT_LANGUAGE, outputLanguages.key]);
  const legacy = stored[LEGACY_OUTPUT_LANGUAGE];
  if (legacy === undefined) return;
  if (typeof legacy === 'string' && legacy && stored[outputLanguages.key] === undefined) {
    await area.set({ [outputLanguages.key]: [legacy] });
  }
  await area.remove(LEGACY_OUTPUT_LANGUAGE);
}
