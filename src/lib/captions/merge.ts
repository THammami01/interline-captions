import { DEFAULT_BOX_POSITION, type BoxPosition, type PrefixStyle, type TextDirection } from '../settings';
import {
  eventEnd,
  textEvents,
  type Json3,
  type Json3Event,
  type Json3WindowPosition,
  type Json3WindowStyle,
} from './json3';
import { cleanText, createRevealer, joinText } from './text';

/** One line of the merged captions. */
export interface CaptionLine {
  /** What goes in the line's prefix, e.g. "EN". */
  tag: string;
  /** YouTube's translation of the original into this line's language; none for the line showing the original. */
  translation?: Json3;
  /** The translation's language code, used to split it into words. */
  locale?: string;
}

export interface MergeOptions {
  /** What goes in front of each line: the tags (the default), a dash or nothing. */
  prefix?: PrefixStyle;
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
   * Which way every line reads. 'default' (or unset) leaves it to the track:
   * left to right, unless the video's captions say otherwise.
   */
  direction?: TextDirection;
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
 * Combines the original track and YouTube's translations of it into one track
 * whose captions show `lines` in order, e.g. "[EN] translation" / "[DE]
 * original" (or with a dash in front of each line, or nothing, depending on
 * `options.prefix`).
 */
export function mergeTracks(original: Json3, lines: readonly CaptionLine[], options: MergeOptions = {}): Json3 {
  return hasWordTiming(original) ? mergeWordTimed(original, lines, options) : mergeCaptions(original, lines, options);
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

/**
 * Unicode marks that make a line read right to left or left to right, whatever
 * the caption box's own direction. The box's direction can't be set instead:
 * the window style's print direction works only until the CC menu shows a
 * right-to-left language, and then the player makes every window right to left.
 */
const ISOLATES: Record<TextDirection, [string, string]> = {
  default: ['', ''],
  rtl: ['\u2067', '\u2069'], // RIGHT-TO-LEFT ISOLATE … POP DIRECTIONAL ISOLATE
  ltr: ['\u2066', '\u2069'], // LEFT-TO-RIGHT ISOLATE … POP DIRECTIONAL ISOLATE
};

/** A caption's text: one line per language that has something to show, in order. */
function formatLines(options: MergeOptions, lines: readonly CaptionLine[], texts: readonly string[]): string {
  const [open, close] = ISOLATES[options.direction ?? 'default'];
  return lines
    .map((line, i) => (texts[i] ? open + linePrefix(options.prefix, line.tag) + texts[i] + close : ''))
    .filter(Boolean)
    .join('\n');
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

/**
 * The same for lines read right to left: the box's right edge at 80%, text
 * aligned right, so a line grows to the left and its first words stay put.
 */
const AUTO_CAPTION_COLUMN_RTL = { anchorColumn: 2, ahHorPos: 80, juJustifCode: 1 } as const;

/** The caption window for a spot on the video, anchored at that corner or edge. */
function placementAt(spot: BoxPosition, wordTimed: boolean, rightToLeft: boolean): Placement {
  const [rowName, columnName] = spot.split('-') as [keyof typeof ROWS, keyof typeof COLUMNS];
  const row = ROWS[rowName];
  const autoColumn = rightToLeft ? AUTO_CAPTION_COLUMN_RTL : AUTO_CAPTION_COLUMN;
  const column = wordTimed && columnName === 'center' ? autoColumn : COLUMNS[columnName];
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
// Uploaded captions: each caption gets the translations shown at the same time.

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

function mergeCaptions(original: Json3, lines: readonly CaptionLine[], options: MergeOptions): Json3 {
  const cues = toCues(original);
  // Per line, the translated cues that go with each original cue.
  const translations = lines.map((line) => (line.translation ? groupBySpan(cues, toCues(line.translation)) : null));
  // Roll-up tracks without word timing keep earlier lines on screen; shown as
  // pop-on captions they would pile up, so each one ends when the next begins.
  const rollUp = original.events.some((event) => event.aAppend);
  const spot = options.position ?? DEFAULT_BOX_POSITION;
  const moved = spot === DEFAULT_BOX_POSITION ? null : placementAt(spot, false, options.direction === 'rtl');

  const events: Json3Event[] = [];
  cues.forEach((cue, i) => {
    const next = cues[i + 1];
    const end = rollUp && next ? Math.min(cue.end, next.start) : cue.end;
    const texts = lines.map((line, l) => {
      const groups = translations[l];
      return groups ? joinText((groups[i] ?? []).map((t) => t.text), line.locale) : cue.text;
    });
    const text = formatLines(options, lines, texts);
    if (!text) return; // the original isn't shown, and nothing was translated here
    const event: Json3Event = {
      tStartMs: cue.start,
      dDurationMs: Math.max(0, end - cue.start),
      segs: [{ utf8: text }],
    };
    if (moved) {
      event.wpWinPosId = 1;
      event.wsWinStyleId = 1;
    } else if (!rollUp) {
      // Keep the creator's on-screen position (e.g. captions moved to the top).
      if (cue.event.wpWinPosId !== undefined) event.wpWinPosId = cue.event.wpWinPosId;
      if (cue.event.wsWinStyleId !== undefined) event.wsWinStyleId = cue.event.wsWinStyleId;
    }
    events.push(event);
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
// grows word by word as it is spoken; the translations have no real per-word
// timing, so they grow at the same pace and all lines finish together. With
// `streamWords` off, each caption appears whole when its first word is spoken.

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
  /** Per caption line, its translation of the phrase: '' for the original's line, or where YouTube has none. */
  translations: string[];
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

function toPhrase(lines: Pick<Line, 'words' | 'end'>[], translations: string[]): Phrase {
  const words = lines.flatMap((line) => line.words).sort((a, b) => a.time - b.time);
  return {
    words,
    times: [...new Set(words.map((word) => word.time))],
    end: Math.max(...lines.map((line) => line.end)),
    translations,
  };
}

/**
 * Groups original lines with their translations. YouTube translates line by
 * line, keeping each line's start time, but now and then folds a line into
 * the following one: that line has no translation of its own, and its words
 * join the next line's. Every language is translated from the same lines, so
 * the first translation decides where phrases end and the others follow it.
 */
function buildPhrases(lines: Line[], captionLines: readonly CaptionLine[]): Phrase[] {
  // Each line owns the time until the next line starts.
  const spans = lines.map((line, i) => ({ start: line.start, end: lines[i + 1]?.start ?? line.end }));
  const cues = captionLines.map((line) => (line.translation ? groupBySpan(spans, toCues(line.translation)) : null));
  const lead = cues.findIndex((groups) => groups !== null);
  const translationsOf = (from: number, to: number) =>
    captionLines.map((line, l) =>
      joinText(
        (cues[l] ?? []).slice(from, to).flatMap((group) => group.map((cue) => cue.text)),
        line.locale,
      ),
    );

  // Which lines each phrase takes, as [from, to) ranges.
  const ranges: [number, number][] = [];
  let first = 0;
  lines.forEach((_, i) => {
    if ((cues[lead]?.[i]?.length ?? 0) > 0) {
      ranges.push([first, i + 1]);
      first = i + 1;
    } else if (i + 1 - first >= MAX_JOINED_LINES) {
      ranges.push([first, first + 1]);
      first += 1;
    }
  });

  // Lines left over at the very end: YouTube can only have folded them into the previous line.
  const last = ranges.at(-1);
  if (first < lines.length && last && translationsOf(last[0], last[1])[lead]) {
    last[1] = lines.length;
  } else {
    for (let i = first; i < lines.length; i++) ranges.push([i, i + 1]);
  }
  return ranges.map(([from, to]) => toPhrase(lines.slice(from, to), translationsOf(from, to)));
}

function mergeWordTimed(original: Json3, lines: readonly CaptionLine[], options: MergeOptions): Json3 {
  const stream = options.streamWords ?? true;
  // A line shown whole has been readable from the start, so the next one can follow at once.
  const minFull = stream ? (options.minFullLineMs ?? DEFAULT_MIN_FULL_LINE_MS) : 0;
  const phrases = buildPhrases(toLines(original), lines);
  /** The caption text: the original as far as `shown`, each translation as far as `reveal` gives it. */
  const captionText = (shown: string, reveal: (l: number) => string) =>
    formatLines(
      options,
      lines,
      lines.map((line, l) => (line.translation ? reveal(l) : shown)),
    );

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
      const text = captionText(fullOriginal, (l) => phrase.translations[l] ?? '');
      if (end > start && text) {
        events.push({ tStartMs: start, dDurationMs: end - start, wWinId: WINDOW_ID, segs: [{ utf8: text }] });
      }
      return;
    }

    const reveals = lines.map((line, l) => createRevealer(phrase.translations[l] ?? '', line.locale));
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
      const text = captionText(shown, (l) => (phrase.translations[l] ? reveals[l]!(fraction) : ''));
      if (!text) return;
      // Without the original on screen, a word can pass without changing what's shown.
      const previous = events.at(-1);
      if (previous && previous.segs?.[0]?.utf8 === text && eventEnd(previous) === time) {
        previous.dDurationMs = stepEnd - previous.tStartMs;
        return;
      }
      events.push({ tStartMs: time, dDurationMs: stepEnd - time, wWinId: WINDOW_ID, segs: [{ utf8: text }] });
    });
  });
  events.sort((a, b) => a.tStartMs - b.tStartMs);

  // Every caption goes into one window that lasts the whole track, like
  // YouTube's own auto-captions. The player keeps a window where the viewer
  // drags it; captions that each opened a window of their own would jump back
  // to the default position on the next word.
  const last = events.at(-1);
  const windowEvent: Json3Event = { tStartMs: 0, dDurationMs: last ? eventEnd(last) : 0, id: WINDOW_ID, wpWinPosId: 1, wsWinStyleId: 1 };
  const placement = placementAt(options.position ?? DEFAULT_BOX_POSITION, true, options.direction === 'rtl');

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
