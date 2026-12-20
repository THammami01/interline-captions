import { DEFAULT_BOX_POSITION, type BoxPosition, type PrefixStyle } from '../settings';
import {
  eventEnd,
  textEvents,
  type Json3,
  type Json3Event,
  type Json3WindowPosition,
  type Json3WindowStyle,
} from './json3';
import { cleanText, createRevealer, joinText } from './text';

export interface MergeOptions {
  /** Tag for the original language, e.g. "DE". */
  sourceTag: string;
  /** Tag for the translation, e.g. "EN". */
  targetTag: string;
  /** What goes in front of each line: the tags (the default), a dash or nothing. */
  prefix?: PrefixStyle;
  /** Language code of the translation, used to split it into words. */
  targetLocale?: string;
  /**
   * Auto-generated captions: show each line word by word as it is spoken
   * (the default), or whole from its first word on.
   */
  streamWords?: boolean;
  /**
   * Where the caption box goes. Bottom centre, the default, leaves captions
   * where YouTube puts them; any other spot moves every caption there.
   */
  position?: BoxPosition;
  /**
   * Auto-generated captions shown word by word: how long a finished line stays
   * fully on screen before the next line may replace it, so its last words can be read.
   */
  minFullLineMs?: number;
}

export const DEFAULT_MIN_FULL_LINE_MS = 800;
/** Auto-generated captions: how long a line stays up after its last word when nothing follows. */
const MIN_TAIL_MS = 1000;
/** Auto-generated captions: at most this many lines without a translation are joined to the next line. */
const MAX_JOINED_LINES = 3;
/** Auto-generated captions: the one window every caption is drawn into, as in YouTube's own tracks. */
const WINDOW_ID = 1;

/**
 * Combines the original track and YouTube's translation of it into one track
 * whose captions read "[DE] original" / "[EN] translation" (or "- original" /
 * "- translation", or the two lines alone, depending on `options.prefix`).
 */
export function mergeTracks(original: Json3, translated: Json3, options: MergeOptions): Json3 {
  return hasWordTiming(original)
    ? mergeWordTimed(original, translated, options)
    : mergeCaptions(original, translated, options);
}

/** Auto-generated tracks time every word; uploaded ones show whole captions. */
export function hasWordTiming(track: Json3): boolean {
  return textEvents(track).some((event) => event.segs.some((seg) => (seg.tOffsetMs ?? 0) > 0));
}

/** The start of a caption line: "[DE] ", "- " or nothing. */
function linePrefix(prefix: PrefixStyle | undefined, tag: string): string {
  if (prefix === 'dash') return '- ';
  if (prefix === 'none') return '';
  return `[${tag}] `;
}

export function formatDual(options: MergeOptions, original: string, translation: string): string {
  const lines: string[] = [];
  if (original) lines.push(linePrefix(options.prefix, options.sourceTag) + original);
  if (translation) lines.push(linePrefix(options.prefix, options.targetTag) + translation);
  return lines.join('\n');
}

interface Placement {
  position: Json3WindowPosition;
  style: Json3WindowStyle;
}

const ROWS = {
  top: { anchorRow: 0, avVerPos: 0 },
  bottom: { anchorRow: 2, avVerPos: 100 },
} as const;

// Text lines up with the side of the video the box is on.
const COLUMNS = {
  left: { anchorColumn: 0, ahHorPos: 0, juJustifCode: 0 },
  center: { anchorColumn: 1, ahHorPos: 50, juJustifCode: 2 },
  right: { anchorColumn: 2, ahHorPos: 100, juJustifCode: 1 },
} as const;

/**
 * Where YouTube puts its own auto-captions: the box's left edge at 20% of the
 * width (the player moves it nearer the edge when captions are enlarged), text
 * aligned left, so a line growing word by word extends to the right instead of
 * re-centring on every word.
 */
const AUTO_CAPTION_COLUMN = { anchorColumn: 0, ahHorPos: 20, juJustifCode: 0 } as const;

/** The caption window for a spot on the video, anchored at that corner or edge. */
function placementAt(spot: BoxPosition, wordTimed: boolean): Placement {
  const [rowName, columnName] = spot.split('-') as [keyof typeof ROWS, keyof typeof COLUMNS];
  const row = ROWS[rowName];
  const column = wordTimed && columnName === 'center' ? AUTO_CAPTION_COLUMN : COLUMNS[columnName];
  return {
    position: { apPoint: row.anchorRow * 3 + column.anchorColumn, ahHorPos: column.ahHorPos, avVerPos: row.avVerPos },
    style: { juJustifCode: column.juJustifCode },
  };
}

interface Span {
  start: number;
  end: number;
}

/**
 * Index of the span `target` belongs to: the one starting at the same moment
 * (YouTube keeps the timing when translating), else the one it overlaps most,
 * else the nearest. `spans` must be sorted by start and not empty.
 */
function closestSpan(spans: readonly Span[], target: Span): number {
  let low = 0;
  let high = spans.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if ((spans[mid]?.start ?? Infinity) <= target.start) low = mid;
    else high = mid - 1;
  }
  if (spans[low]?.start === target.start) return low;

  let best = low;
  let bestScore = -Infinity;
  for (let i = Math.max(0, low - 1); i <= Math.min(spans.length - 1, low + 2); i++) {
    const span = spans[i];
    if (!span) continue;
    const overlap = Math.min(span.end, target.end) - Math.max(span.start, target.start);
    const score = overlap > 0 ? overlap : -Math.abs(span.start - target.start);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

/** Collects `items` into one list per span, by the span each belongs to. */
function groupBySpan<T extends Span>(spans: readonly Span[], items: readonly T[]): T[][] {
  const groups: T[][] = spans.map(() => []);
  if (spans.length === 0) return groups;
  for (const item of items) groups[closestSpan(spans, item)]?.push(item);
  return groups;
}

// ---------------------------------------------------------------------------
// Uploaded captions: each caption gets the translation shown at the same time.

interface Cue extends Span {
  text: string;
  event: Json3Event;
}

function toCues(track: Json3): Cue[] {
  return textEvents(track)
    .map((event) => ({
      start: event.tStartMs,
      end: eventEnd(event),
      text: cleanText(event.segs.map((seg) => seg.utf8 ?? '').join('')),
      event,
    }))
    .filter((cue) => cue.text)
    .sort((a, b) => a.start - b.start);
}

function mergeCaptions(original: Json3, translated: Json3, options: MergeOptions): Json3 {
  const cues = toCues(original);
  const translations = groupBySpan(cues, toCues(translated));
  // Roll-up tracks without word timing keep earlier lines on screen; shown as
  // pop-on captions they would pile up, so each one ends when the next begins.
  const rollUp = original.events.some((event) => event.aAppend);
  const spot = options.position ?? DEFAULT_BOX_POSITION;
  const moved = spot === DEFAULT_BOX_POSITION ? null : placementAt(spot, false);

  const events = cues.map((cue, i): Json3Event => {
    const next = cues[i + 1];
    const end = rollUp && next ? Math.min(cue.end, next.start) : cue.end;
    const translation = joinText((translations[i] ?? []).map((t) => t.text), options.targetLocale);
    const event: Json3Event = {
      tStartMs: cue.start,
      dDurationMs: Math.max(0, end - cue.start),
      segs: [{ utf8: formatDual(options, cue.text, translation) }],
    };
    if (moved) {
      event.wpWinPosId = 1;
      event.wsWinStyleId = 1;
    } else if (!rollUp) {
      // Keep the creator's on-screen position (e.g. captions moved to the top).
      if (cue.event.wpWinPosId !== undefined) event.wpWinPosId = cue.event.wpWinPosId;
      if (cue.event.wsWinStyleId !== undefined) event.wsWinStyleId = cue.event.wsWinStyleId;
    }
    return event;
  });

  if (moved) {
    return {
      wireMagic: 'pb3',
      pens: [{}],
      wsWinStyles: [{}, moved.style],
      wpWinPositions: [{}, moved.position],
      events,
    };
  }
  return {
    wireMagic: 'pb3',
    pens: [{}],
    wsWinStyles: rollUp ? [{}] : (original.wsWinStyles ?? [{}]),
    wpWinPositions: rollUp ? [{}] : (original.wpWinPositions ?? [{}]),
    events,
  };
}

// ---------------------------------------------------------------------------
// Auto-generated captions: every word has its own time. The original line
// grows word by word as it is spoken; the translation has no real per-word
// timing, so it grows at the same pace and both finish together. With
// `streamWords` off, each pair appears whole when its first word is spoken.

interface Word {
  /** The seg text as YouTube sends it, including its leading space. */
  raw: string;
  time: number;
}

interface Line extends Span {
  words: Word[];
}

interface Phrase {
  words: Word[];
  /** Times at which new words appear, ascending; never empty. */
  times: number[];
  end: number;
  translation: string;
}

function toLines(track: Json3): Line[] {
  const events = textEvents(track);
  // In languages written with spaces, every word but a line's first arrives
  // with a leading space. Lines joined into one phrase need that space too.
  const laterSegs = events.flatMap((event) => event.segs.slice(1));
  const spaced = laterSegs.filter((seg) => /^\s/.test(seg.utf8 ?? '')).length;
  const lineSeparator = laterSegs.length > 0 && spaced / laterSegs.length > 0.5 ? ' ' : '';

  const lines: Line[] = [];
  for (const event of events) {
    const words: Word[] = [];
    for (const seg of event.segs) {
      const raw = seg.utf8 ?? '';
      const last = words.at(-1);
      if (!raw.trim()) {
        if (last) last.raw += ' ';
        continue;
      }
      words.push({ raw: last ? raw : lineSeparator + raw, time: event.tStartMs + (seg.tOffsetMs ?? 0) });
    }
    if (words.length > 0) lines.push({ start: event.tStartMs, end: eventEnd(event), words });
  }
  return lines.sort((a, b) => a.start - b.start);
}

function toPhrase(lines: Pick<Line, 'words' | 'end'>[], translation: string): Phrase {
  const words = lines.flatMap((line) => line.words).sort((a, b) => a.time - b.time);
  return {
    words,
    times: [...new Set(words.map((word) => word.time))],
    end: Math.max(...lines.map((line) => line.end)),
    translation,
  };
}

/**
 * Groups original lines with their translation. YouTube translates line by
 * line, keeping each line's start time, but now and then folds a line into
 * the following one: that line has no translation of its own, and its words
 * join the next line's.
 */
function buildPhrases(lines: Line[], translated: Json3, locale?: string): Phrase[] {
  // Each line owns the time until the next line starts.
  const spans = lines.map((line, i) => ({ start: line.start, end: lines[i + 1]?.start ?? line.end }));
  const translations = groupBySpan(spans, toCues(translated));

  const phrases: Phrase[] = [];
  let pending: Line[] = [];
  lines.forEach((line, i) => {
    pending.push(line);
    const texts = (translations[i] ?? []).map((cue) => cue.text);
    if (texts.length > 0) {
      phrases.push(toPhrase(pending, joinText(texts, locale)));
      pending = [];
    } else if (pending.length >= MAX_JOINED_LINES) {
      phrases.push(toPhrase(pending.splice(0, 1), ''));
    }
  });

  // Lines left over at the very end: YouTube can only have folded them into the previous line.
  const last = phrases.at(-1);
  if (pending.length > 0 && last?.translation) {
    phrases[phrases.length - 1] = toPhrase([last, ...pending], last.translation);
  } else {
    phrases.push(...pending.map((line) => toPhrase([line], '')));
  }
  return phrases;
}

function mergeWordTimed(original: Json3, translated: Json3, options: MergeOptions): Json3 {
  const stream = options.streamWords ?? true;
  // A line shown whole has been readable from the start, so the next one can follow at once.
  const minFull = stream ? (options.minFullLineMs ?? DEFAULT_MIN_FULL_LINE_MS) : 0;
  const phrases = buildPhrases(toLines(original), translated, options.targetLocale);

  // When a phrase first appears: with its first word, unless the previous
  // phrase only just became complete; then it waits and shows the words
  // spoken meanwhile all at once. The wait is measured from the previous
  // phrase's real last word, so it never adds up across phrases.
  const startOf = (p: number): number => {
    const phrase = phrases[p];
    if (!phrase) return Infinity;
    const previousComplete = phrases[p - 1]?.times.at(-1) ?? -Infinity;
    return Math.max(phrase.times[0] ?? 0, previousComplete + minFull);
  };

  const events: Json3Event[] = [];
  phrases.forEach((phrase, p) => {
    const start = startOf(p);
    const lastWord = phrase.times.at(-1) ?? start;
    const end = Math.min(Math.max(phrase.end, lastWord + MIN_TAIL_MS, start + MIN_TAIL_MS), startOf(p + 1));

    const fullOriginal = cleanText(phrase.words.map((word) => word.raw).join(''));
    if (!stream) {
      if (end > start) {
        events.push({
          tStartMs: start,
          dDurationMs: end - start,
          wWinId: WINDOW_ID,
          segs: [{ utf8: formatDual(options, fullOriginal, phrase.translation) }],
        });
      }
      return;
    }

    const reveal = createRevealer(phrase.translation, options.targetLocale);
    const stepTimes = [start, ...phrase.times.filter((time) => time > start)];

    stepTimes.forEach((time, s) => {
      const stepEnd = Math.min(stepTimes[s + 1] ?? end, end);
      if (stepEnd <= time) return;
      const shown = cleanText(
        phrase.words
          .filter((word) => word.time <= time)
          .map((word) => word.raw)
          .join(''),
      );
      const fraction = fullOriginal ? shown.length / fullOriginal.length : 1;
      events.push({
        tStartMs: time,
        dDurationMs: stepEnd - time,
        wWinId: WINDOW_ID,
        segs: [{ utf8: formatDual(options, shown, phrase.translation ? reveal(fraction) : '') }],
      });
    });
  });
  events.sort((a, b) => a.tStartMs - b.tStartMs);

  // Every caption goes into one window that lasts the whole track, like
  // YouTube's own auto-captions. The player keeps a window where the viewer
  // drags it; captions that each opened a window of their own would jump back
  // to the default position on the next word.
  const last = events.at(-1);
  const windowEvent: Json3Event = { tStartMs: 0, dDurationMs: last ? eventEnd(last) : 0, id: WINDOW_ID, wpWinPosId: 1, wsWinStyleId: 1 };
  const placement = placementAt(options.position ?? DEFAULT_BOX_POSITION, true);

  return {
    wireMagic: 'pb3',
    pens: [{}],
    // Mode 0: the window shows only the current caption, sized to fit it.
    // Without it, the player treats a window holding many captions as one to
    // lay out all of them in advance, and sizes the box to fit the whole track.
    wsWinStyles: [{}, { mhModeHint: 0, ...placement.style }],
    wpWinPositions: [{}, placement.position],
    // The window comes first: the player looks it up when it reads each caption.
    events: last ? [windowEvent, ...events] : [],
  };
}
