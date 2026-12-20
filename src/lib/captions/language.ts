/**
 * Language codes as YouTube uses them: mostly ISO 639-1 ("de"), sometimes with
 * a region ("pt-PT", "en-GB") or script ("zh-Hans"), plus a few legacy codes
 * ("iw" for Hebrew).
 */
export function normalizeLanguage(code: string): string {
  const lower = code.trim().toLowerCase().replace(/_/g, '-');
  const primary = lower.split('-')[0] ?? lower;
  if (primary === 'zh') return /hant|tw|hk|mo/.test(lower) ? 'zh-hant' : 'zh-hans';
  if (primary === 'he') return 'iw';
  return primary;
}

/** True when a track in `a` needs no translation to be read in `b`. */
export function isSameLanguage(a: string, b: string): boolean {
  return normalizeLanguage(a) === normalizeLanguage(b);
}

/** The short tag for a language, e.g. "DE" for "de" or "HE" for "iw". */
export function languageTag(code: string): string {
  const normalized = normalizeLanguage(code);
  return (normalized === 'iw' ? 'he' : (normalized.split('-')[0] ?? normalized)).toUpperCase();
}

/** The tags in front of the lines, e.g. "EN" and "DE", one per language code. */
export function lineTags(codes: readonly string[]): string[] {
  const short = codes.map(languageTag);
  // e.g. Simplified and Traditional Chinese: keep the script so the lines differ.
  return codes.map((code, i) =>
    short.indexOf(short[i]!) === short.lastIndexOf(short[i]!) ? short[i]! : normalizeLanguage(code).toUpperCase(),
  );
}

export interface PlannedLine {
  /** The language the line is in. */
  code: string;
  /** The line shows the captions the video came with, not a translation. */
  original: boolean;
  /** What goes in the line's prefix, e.g. "EN". */
  tag: string;
}

/**
 * The caption lines to show, in order: one per output language, then the
 * language YouTube's CC menu shows, when wanted and not among them already.
 * Each line is the video's own captions where they are in its language, and
 * YouTube's translation of them otherwise.
 *
 * `source` is the language of the video's track picked in the CC menu, and
 * `picked` the language the menu shows it in: the same, or the one picked
 * under Auto-translate.
 */
export function planLines(
  source: string,
  picked: string,
  outputs: readonly string[],
  showPicked: boolean,
): PlannedLine[] {
  const lines: Omit<PlannedLine, 'tag'>[] = [];
  const add = (code: string) => {
    if (lines.some((line) => isSameLanguage(line.code, code))) return;
    const original = isSameLanguage(code, source);
    lines.push({ code: original ? source : code, original });
  };
  outputs.forEach(add);
  if (showPicked) add(picked);
  const tags = lineTags(lines.map((line) => line.code));
  return lines.map((line, i) => ({ ...line, tag: tags[i]! }));
}

/** True when `lines` hold nothing but what YouTube's CC menu shows anyway, in `picked`: no need to change it. */
export function showsOnlyPicked(lines: readonly Pick<PlannedLine, 'code'>[], picked: string): boolean {
  return lines.length === 0 || (lines.length === 1 && isSameLanguage(lines[0]!.code, picked));
}
