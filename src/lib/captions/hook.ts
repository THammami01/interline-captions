import {
  DEFAULT_CAPTION_SETTINGS,
  parseCaptionSettings,
  SETTINGS_ATTRIBUTE,
  SETTINGS_EVENT,
  type CaptionSettings,
} from '../bridge';
import { isJson3, type Json3 } from './json3';
import { planLines, showsOnlyPicked, type PlannedLine } from './language';
import { mergeTracks, type CaptionLine } from './merge';

/**
 * Runs inside YouTube's page. YouTube's player downloads captions with an
 * XMLHttpRequest to /api/timedtext. This hook answers that request itself:
 * it fetches the same track as is and translated by YouTube (via `tlang`)
 * into each caption language, merges them into one track and hands that to
 * the player, which renders it in its own caption box like any other track.
 *
 * Reusing the player's own URL matters: it carries the signature (and, when
 * YouTube asks for one, the proof-of-origin token) a hand-built URL would lack.
 */

const LOG_PREFIX = '[Interline]';
/** How long a caption request waits for the bridge to report the settings. */
const SETTINGS_WAIT_MS = 1500;
const FETCH_TIMEOUT_MS = 10_000;
/** Downloaded tracks kept: up to six per video (the original and five translations). */
const CACHE_SIZE = 32;

type Build = (url: URL) => Promise<string | null>;

interface PlayerElement extends HTMLElement {
  getOption?(module: string, option: string): unknown;
  setOption?(module: string, option: string, value: unknown): void;
}

export function installCaptionHook(): void {
  const page = window as Window & { __interlineCaptionHook?: true };
  if (page.__interlineCaptionHook) return;
  page.__interlineCaptionHook = true;

  const settings = watchSettings();
  const build = createTrackBuilder(settings.get);
  hookXhr(build);
  hookFetch(build);
  // Captions already on screen were built with the previous settings.
  settings.onChange(reloadCaptions);
}

/** Returns the caption URL if this request is the player asking for a json3 track. */
export function parseCaptionUrl(raw: string, base: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return null;
  }
  if (url.pathname !== '/api/timedtext' || !/(^|\.)youtube\.com$/.test(url.hostname)) return null;
  if (url.searchParams.get('fmt') !== 'json3' || !url.searchParams.get('lang')) return null;
  return url;
}

function watchSettings() {
  // The bridge content script sets the attribute, then fires the event.
  const root = document.documentElement;
  let raw = root.getAttribute(SETTINGS_ATTRIBUTE);
  let current = parseCaptionSettings(raw);
  const listeners = new Set<() => void>();

  document.addEventListener(SETTINGS_EVENT, () => {
    const nextRaw = root.getAttribute(SETTINGS_ATTRIBUTE);
    const next = parseCaptionSettings(nextRaw);
    if (!next || nextRaw === raw) return;
    raw = nextRaw;
    current = next;
    listeners.forEach((listener) => listener());
  });

  return {
    async get(): Promise<CaptionSettings> {
      if (current) return current;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, SETTINGS_WAIT_MS);
        document.addEventListener(SETTINGS_EVENT, () => (clearTimeout(timer), resolve()), { once: true });
      });
      return current ?? DEFAULT_CAPTION_SETTINGS;
    },
    onChange(listener: () => void) {
      listeners.add(listener);
    },
  };
}

function createTrackBuilder(getSettings: () => Promise<CaptionSettings>): Build {
  // Captured before hookFetch replaces window.fetch, so these requests skip the hook.
  const fetchDirect = window.fetch.bind(window);
  // Downloads are kept rather than merged tracks, so a change of settings
  // merges them again without downloading anything twice.
  const downloads = new Map<string, Promise<Json3 | null>>();

  async function fetchTrack(url: URL): Promise<Json3 | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetchDirect(url.href, { credentials: 'include', signal: controller.signal });
      if (!response.ok) return null;
      const body = await response.text();
      if (!body.trim()) return null;
      const data: unknown = JSON.parse(body);
      return isJson3(data) ? data : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function download(url: URL): Promise<Json3 | null> {
    let pending = downloads.get(url.href);
    if (!pending) {
      pending = fetchTrack(url);
      downloads.set(url.href, pending);
      if (downloads.size > CACHE_SIZE) downloads.delete(downloads.keys().next().value!);
    }
    const track = await pending;
    if (!track && downloads.get(url.href) === pending) downloads.delete(url.href); // try again next time
    return track;
  }

  /** The merged track as JSON, or null to let the player's request through untouched. */
  const build: Build = async (requestUrl) => {
    try {
      const settings = await getSettings();
      // Signed out, switched off, or the bridge never reported: YouTube's own captions.
      if (!settings.signedIn || !settings.enabled) return null;
      // The video's track picked in the CC menu, and the language the menu
      // shows it in: as is, or auto-translated by YouTube (`tlang`).
      const source = requestUrl.searchParams.get('lang') ?? '';
      const picked = requestUrl.searchParams.get('tlang') || source;
      const plan = planLines(source, picked, settings.outputLanguages, settings.showCcLanguage);
      // Only what the player asked for anyway: YouTube's own captions, as they are.
      if (showsOnlyPicked(plan, picked)) return null;

      // The track the player asked for may itself be a YouTube auto-translation
      // (picked in the CC menu); the original is the same URL without `tlang`.
      const originalUrl = new URL(requestUrl.href);
      originalUrl.searchParams.delete('tlang');
      const translatedUrl = (code: string) => {
        const url = new URL(originalUrl.href);
        url.searchParams.set('tlang', code);
        return url;
      };

      const [original, ...translations] = await Promise.all([
        download(originalUrl),
        ...plan.map((line) => (line.original ? null : download(translatedUrl(line.code)))),
      ]);
      if (!original) return null;

      // A translation YouTube didn't deliver leaves its line out; it is asked for again next time.
      const shown: PlannedLine[] = [];
      const lines: CaptionLine[] = [];
      plan.forEach((line, i) => {
        const translation = translations[i];
        if (line.original) lines.push({ tag: line.tag });
        else if (translation) lines.push({ tag: line.tag, translation, locale: line.code });
        else return console.warn(LOG_PREFIX, `YouTube sent no ${line.code} translation; showing the other lines.`);
        shown.push(line);
      });
      if (showsOnlyPicked(shown, picked)) return null;

      const merged = mergeTracks(original, lines, {
        prefix: settings.prefix,
        direction: settings.direction,
        streamWords: settings.streamWords,
        streamStyle: settings.streamStyle,
        position: settings.position,
      });
      return JSON.stringify(merged);
    } catch (error) {
      console.warn(LOG_PREFIX, 'Could not combine captions; showing YouTube’s own.', error);
      return null;
    }
  };

  return build;
}

const FAKED_MEMBERS = [
  'readyState',
  'status',
  'statusText',
  'responseURL',
  'response',
  'responseText',
  'getResponseHeader',
  'getAllResponseHeaders',
  'abort',
] as const;

function hookXhr(build: Build): void {
  const proto = XMLHttpRequest.prototype;
  const nativeOpen = proto.open as (this: XMLHttpRequest, ...args: unknown[]) => void;
  const nativeSend = proto.send;
  const captionRequests = new WeakMap<XMLHttpRequest, URL>();

  proto.open = function (this: XMLHttpRequest, ...args: unknown[]) {
    // An XHR object can be reused: drop anything faked for a previous request.
    for (const member of FAKED_MEMBERS) delete (this as unknown as Record<string, unknown>)[member];
    const url = String(args[0]).toUpperCase() === 'GET' ? parseCaptionUrl(String(args[1]), location.href) : null;
    if (url) captionRequests.set(this, url);
    else captionRequests.delete(this);
    return nativeOpen.apply(this, args);
  } as typeof proto.open;

  proto.send = function (this: XMLHttpRequest, body?: Document | XMLHttpRequestBodyInit | null) {
    const url = captionRequests.get(this);
    if (!url) return nativeSend.call(this, body);

    const xhr = this;
    let aborted = false;
    const nativeAbort = xhr.abort;
    xhr.abort = function () {
      aborted = true;
      return nativeAbort.call(xhr);
    };
    void build(url).then((merged) => {
      if (aborted) return;
      if (merged === null) nativeSend.call(xhr, body);
      else respond(xhr, url, merged);
    });
  };
}

/** Completes a request that was never sent, as if the server had answered with `text`. */
function respond(xhr: XMLHttpRequest, url: URL, text: string): void {
  const bytes = new TextEncoder().encode(text);
  const type = xhr.responseType;
  const response =
    type === 'json' ? JSON.parse(text)
    : type === 'arraybuffer' ? bytes.buffer
    : type === 'blob' ? new Blob([bytes], { type: 'application/json' })
    : text;
  // The player reads Content-Length, so it has to match the merged body.
  const headers: Record<string, string> = {
    'content-type': 'application/json; charset=UTF-8',
    'content-length': String(bytes.length),
  };
  const values: Record<string, unknown> = {
    readyState: XMLHttpRequest.DONE,
    status: 200,
    statusText: 'OK',
    responseURL: url.href,
    response,
    responseText: text,
  };
  for (const [member, value] of Object.entries(values)) {
    Object.defineProperty(xhr, member, { configurable: true, get: () => value });
  }
  xhr.getResponseHeader = (name: string) => headers[name.toLowerCase()] ?? null;
  xhr.getAllResponseHeaders = () => Object.entries(headers).map(([name, value]) => `${name}: ${value}\r\n`).join('');

  const progress = { lengthComputable: true, loaded: bytes.length, total: bytes.length };
  xhr.dispatchEvent(new Event('readystatechange'));
  xhr.dispatchEvent(new ProgressEvent('load', progress));
  xhr.dispatchEvent(new ProgressEvent('loadend', progress));
}

/** The player uses XHR today; this covers it switching to fetch. */
function hookFetch(build: Build): void {
  const nativeFetch = window.fetch;
  window.fetch = function (input: RequestInfo | URL, init?: RequestInit) {
    const raw = input instanceof Request ? input.url : String(input);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const url = method === 'GET' ? parseCaptionUrl(raw, location.href) : null;
    if (!url) return nativeFetch.call(window, input, init);
    return build(url).then((merged) =>
      merged === null
        ? nativeFetch.call(window, input, init)
        : new Response(merged, { status: 200, headers: { 'content-type': 'application/json; charset=UTF-8' } }),
    );
  };
}

/** Makes every player showing captions download them again, which goes through the hook. */
function reloadCaptions(): void {
  for (const player of document.querySelectorAll<PlayerElement>('.html5-video-player')) {
    try {
      const track = player.getOption?.('captions', 'track') as { languageCode?: string } | undefined;
      if (track?.languageCode) player.setOption?.('captions', 'reload', true);
    } catch (error) {
      console.warn(LOG_PREFIX, 'Could not reload captions.', error);
    }
  }
}
