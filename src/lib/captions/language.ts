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

export interface LanguageTags {
  source: string;
  target: string;
}

/** The short tag for a language, e.g. "DE" for "de" or "HE" for "iw". */
export function languageTag(code: string): string {
  const normalized = normalizeLanguage(code);
  return (normalized === 'iw' ? 'he' : (normalized.split('-')[0] ?? normalized)).toUpperCase();
}

/** The tags in front of each line, e.g. "DE" and "EN". */
export function languageTags(source: string, target: string): LanguageTags {
  const tags = { source: languageTag(source), target: languageTag(target) };
  if (tags.source === tags.target) {
    // e.g. Simplified and Traditional Chinese: keep the script so the lines differ.
    return { source: normalizeLanguage(source).toUpperCase(), target: normalizeLanguage(target).toUpperCase() };
  }
  return tags;
}
