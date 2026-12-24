const INVISIBLE = /[​-‍⁠﻿]/g;

/**
 * Turns caption text into a single display line: joins YouTube's line breaks,
 * collapses runs of spaces, and repairs the stray punctuation YouTube's
 * auto-translate leaves at the start of a line ("overseers\n.  Knowing").
 */
export function cleanText(raw: string): string {
  let text = raw.replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
  text = text.replace(/ ([.,])(?= |$)/g, '$1');
  text = text.replace(/^[.,] */, '');
  return text.trim();
}

/** Languages written without spaces between words. */
const UNSPACED = new Set(['ja', 'zh', 'th', 'lo', 'km', 'my', 'bo', 'dz']);

/** Joins pieces of one caption, with or without spaces depending on the language. */
export function joinText(parts: string[], locale?: string): string {
  const primary = (locale ?? '').toLowerCase().split('-')[0] ?? '';
  return cleanText(parts.join(UNSPACED.has(primary) ? '' : ' '));
}

interface Unit {
  start: number;
  end: number;
}

/**
 * Splits text into the pieces revealed one at a time: a word together with
 * punctuation attached to it ("here.", "[music]", "¿Qué"). Uses the
 * locale's word rules, so languages written without spaces still split.
 */
function revealUnits(text: string, locale?: string): Unit[] {
  const units: Unit[] = [];
  const segmenter = createSegmenter(locale);
  if (!segmenter) {
    for (const match of text.matchAll(/\S+/g)) {
      units.push({ start: match.index, end: match.index + match[0].length });
    }
    return units;
  }

  let pendingStart: number | null = null;
  let afterSpace = true;
  for (const { segment, index, isWordLike } of segmenter.segment(text)) {
    const end = index + segment.length;
    const previous = units.at(-1);
    if (/^\s+$/.test(segment)) {
      afterSpace = true;
    } else if (isWordLike) {
      units.push({ start: pendingStart ?? index, end });
      pendingStart = null;
      afterSpace = false;
    } else if (!afterSpace && previous && pendingStart === null) {
      previous.end = end; // trailing punctuation: "here."
    } else {
      pendingStart ??= index; // leading punctuation: "[music", "¿Qué"
      afterSpace = false;
    }
  }
  if (pendingStart !== null) {
    const last = units.at(-1);
    if (last) last.end = text.length;
    else units.push({ start: pendingStart, end: text.length });
  }
  return units;
}

function createSegmenter(locale?: string): Intl.Segmenter | null {
  if (typeof Intl === 'undefined' || typeof Intl.Segmenter !== 'function') return null;
  try {
    return new Intl.Segmenter(locale, { granularity: 'word' });
  } catch {
    return new Intl.Segmenter(undefined, { granularity: 'word' });
  }
}

/**
 * Returns a function that gives the part of `text` to show once a fraction
 * (0–1) of the original line is on screen. A word shows up once the
 * fraction passes its middle, so both lines fill up at the same pace and
 * finish together. At least one word is always shown.
 */
export function createRevealer(text: string, locale?: string): (fraction: number) => string {
  const shownEnd = createShownEnd(text, locale);
  return (fraction) => text.slice(0, shownEnd(fraction));
}

/** Where the part of `text` shown at a fraction (0–1) of the original line ends, as createRevealer cuts it. */
function createShownEnd(text: string, locale?: string): (fraction: number) => number {
  const units = revealUnits(text, locale);
  return (fraction) => {
    if (fraction >= 1 || units.length <= 1) return text.length;
    const budget = Math.max(0, fraction) * text.length;
    let shownEnd = units[0]?.end ?? text.length;
    for (const unit of units) {
      if ((unit.start + unit.end) / 2 > budget) break;
      shownEnd = unit.end;
    }
    return shownEnd;
  };
}

/**
 * Returns a function that gives the part of `text` to light up while the
 * original goes from fraction `from` to `to` (0–1): the words createRevealer
 * would add between the two, or the last word shown when it adds none. As
 * [start, end) in `text`; from 0 the part starts at the beginning.
 */
export function createLighter(text: string, locale?: string): (from: number, to: number) => [number, number] {
  const units = revealUnits(text, locale);
  const shownEnd = createShownEnd(text, locale);
  return (from, to) => {
    const end = shownEnd(to);
    let start = from > 0 ? shownEnd(from) : 0;
    if (start >= end) {
      // Nothing new this step: keep the last word shown lit.
      const last = units.filter((unit) => unit.end <= end).at(-1);
      start = last ? last.start : 0;
    }
    return [Math.min(start, end), end];
  };
}
