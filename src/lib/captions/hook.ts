import { DEFAULT_OUTPUT_LANGUAGE, LANGUAGE_ATTRIBUTE, LANGUAGE_EVENT } from '../bridge';
import { isJson3, type Json3 } from './json3';
import { isSameLanguage, languageTags } from './language';
import { mergeTracks } from './merge';

/**
 * Runs inside YouTube's page. YouTube's player downloads captions with an
 * XMLHttpRequest to /api/timedtext. This hook answers that request itself:
 * it fetches the same track twice (as is, and translated by YouTube via
 * `tlang`), merges both into one track and hands that to the player, which
 * renders it in its own caption box like any other caption track.
 *
 * Reusing the player's own URL matters: it carries the signature (and, when
 * YouTube asks for one, the proof-of-origin token) a hand-built URL would lack.
 */

const LOG_PREFIX = '[Dualine]';
/** How long a caption request waits for the bridge to report the output language. */
const LANGUAGE_WAIT_MS = 1500;
const FETCH_TIMEOUT_MS = 10_000;
const CACHE_SIZE = 16;

type Build = (url: URL) => Promise<string | null>;

interface PlayerElement extends HTMLElement {
  getOption?(module: string, option: string): unknown;
  setOption?(module: string, option: string, value: unknown): void;
}

export function installCaptionHook(): void {
  const page = window as Window & { __dualineCaptionHook?: true };
  if (page.__dualineCaptionHook) return;
  page.__dualineCaptionHook = true;

  const language = watchOutputLanguage();
  const build = createTrackBuilder(language.get);
  hookXhr(build);
  hookFetch(build);
  // Captions already on screen were built for the previous language.
  language.onChange(reloadCaptions);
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

function watchOutputLanguage() {
  // The bridge content script sets the attribute, then fires the event.
  const root = document.documentElement;
  const read = () => root.getAttribute(LANGUAGE_ATTRIBUTE);
  let current = read();
  const listeners = new Set<(language: string) => void>();

  document.addEventListener(LANGUAGE_EVENT, () => {
    const next = read();
    if (!next || next === current) return;
    current = next;
    listeners.forEach((listener) => listener(next));
  });

  return {
    async get(): Promise<string> {
      if (current) return current;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, LANGUAGE_WAIT_MS);
        document.addEventListener(LANGUAGE_EVENT, () => (clearTimeout(timer), resolve()), { once: true });
      });
      return current ?? read() ?? DEFAULT_OUTPUT_LANGUAGE;
    },
    onChange(listener: (language: string) => void) {
      listeners.add(listener);
    },
  };
}

function createTrackBuilder(getLanguage: () => Promise<string>): Build {
  // Captured before hookFetch replaces window.fetch, so these requests skip the hook.
  const fetchDirect = window.fetch.bind(window);
  const cache = new Map<string, Promise<string | null>>();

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

  async function merge(originalUrl: URL, translatedUrl: URL, source: string, target: string): Promise<string | null> {
    const [original, translated] = await Promise.all([fetchTrack(originalUrl), fetchTrack(translatedUrl)]);
    if (!original || !translated) return null;
    const tags = languageTags(source, target);
    const merged = mergeTracks(original, translated, { sourceTag: tags.source, targetTag: tags.target, targetLocale: target });
    return JSON.stringify(merged);
  }

  /** The merged track as JSON, or null to let the player's request through untouched. */
  const build: Build = async (requestUrl) => {
    try {
      const source = requestUrl.searchParams.get('lang') ?? '';
      const target = await getLanguage();
      if (isSameLanguage(source, target)) return null;

      // The track the player asked for may itself be a YouTube auto-translation
      // (picked in the CC menu); the original is the same URL without `tlang`.
      const originalUrl = new URL(requestUrl.href);
      originalUrl.searchParams.delete('tlang');
      const translatedUrl = new URL(originalUrl.href);
      translatedUrl.searchParams.set('tlang', target);

      const key = `${originalUrl.href}#${target}`;
      let pending = cache.get(key);
      if (!pending) {
        pending = merge(originalUrl, translatedUrl, source, target);
        cache.set(key, pending);
        if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
      }
      const merged = await pending;
      if (merged === null) cache.delete(key); // try again next time
      return merged;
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
