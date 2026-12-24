import { describe, expect, it } from 'vitest';
import type { BoxPosition, TextDirection } from '../settings';
import fixture from './__fixtures__/kurzgesagt-ki.json';
import { eventEnd, textEvents, type Json3 } from './json3';
import { isSameLanguage, languageTag, lineTags, planLines, showsOnlyPicked } from './language';
import { hasWordTiming, mergeTracks, type CaptionLine, type MergeOptions } from './merge';
import { cleanText, createRevealer } from './text';

const asrDe = fixture.asrDe as Json3;
const asrEn = fixture.asrEn as Json3;
const manDe = fixture.manDe as Json3;
const manEn = fixture.manEn as Json3;
const options: MergeOptions = {};
/** The original, then YouTube's English translation of it: the order most tests below read. */
const manLines: CaptionLine[] = [{ tag: 'DE' }, { tag: 'EN', locale: 'en', translation: manEn }];
const asrLines: CaptionLine[] = [{ tag: 'DE' }, { tag: 'EN', locale: 'en', translation: asrEn }];

/** The caption text the player would show at `ms`. */
function shownAt(track: Json3, ms: number): string | undefined {
  const event = textEvents(track).find((e) => e.tStartMs <= ms && ms < eventEnd(e));
  return event?.segs.map((seg) => seg.utf8).join('');
}

describe('cleanText', () => {
  it('joins lines and collapses spaces', () => {
    expect(cleanText('Der 1227 Human Eror Calendar ist endlich da. \nBleib dran oder hol ihn dir direkt im Shop.  ')).toBe(
      'Der 1227 Human Eror Calendar ist endlich da. Bleib dran oder hol ihn dir direkt im Shop.',
    );
  });

  it('repairs punctuation that auto-translate moves to the next line', () => {
    expect(cleanText('decide to outsmart their overseers\n.  Knowing that it is unethical,')).toBe(
      'decide to outsmart their overseers. Knowing that it is unethical,',
    );
    expect(cleanText('.  Science fiction?  No, that actually\nhappened recently.')).toBe(
      'Science fiction? No, that actually happened recently.',
    );
  });

  it('drops zero-width characters', () => {
    expect(cleanText('the AI ​​only')).toBe('the AI only');
  });
});

describe('createRevealer', () => {
  it('fills the translation at the pace of the original', () => {
    const reveal = createRevealer('but not anymore', 'en');
    const original = 'aber jetzt nicht mehr';
    const progress = (shown: string) => shown.length / original.length;
    expect(reveal(progress('aber'))).toBe('but');
    expect(reveal(progress('aber jetzt'))).toBe('but not');
    expect(reveal(progress('aber jetzt nicht'))).toBe('but not');
    expect(reveal(progress(original))).toBe('but not anymore');
  });

  it('always shows at least one word', () => {
    expect(createRevealer('Unfortunately that is wrong', 'en')(0.01)).toBe('Unfortunately');
  });

  it('keeps punctuation with its word', () => {
    const reveal = createRevealer('[music] Hello, world.', 'en');
    expect(reveal(0.05)).toBe('[music]');
    expect(reveal(0.6)).toBe('[music] Hello,');
  });

  it('splits languages written without spaces', () => {
    const text = '今日は天気がいいです。';
    const half = createRevealer(text, 'ja')(0.5);
    expect(half.length).toBeGreaterThan(0);
    expect(half.length).toBeLessThan(text.length);
    expect(text.startsWith(half)).toBe(true);
    expect(createRevealer(text, 'ja')(1)).toBe(text);
  });
});

describe('language', () => {
  it('treats regional variants as the same language', () => {
    expect(isSameLanguage('en', 'en-GB')).toBe(true);
    expect(isSameLanguage('he', 'iw')).toBe(true);
    expect(isSameLanguage('de', 'en')).toBe(false);
    expect(isSameLanguage('zh-Hans', 'zh-Hant')).toBe(false);
    expect(isSameLanguage('zh-CN', 'zh-Hans')).toBe(true);
  });

  it('builds the line tags', () => {
    expect(languageTag('de')).toBe('DE');
    expect(languageTag('iw')).toBe('HE');
    expect(lineTags(['en', 'de'])).toEqual(['EN', 'DE']);
    expect(lineTags(['en', 'iw'])).toEqual(['EN', 'HE']);
    expect(lineTags(['en', 'pt-BR'])).toEqual(['EN', 'PT']);
    expect(lineTags(['zh-Hans', 'en', 'zh-Hant'])).toEqual(['ZH-HANS', 'EN', 'ZH-HANT']);
  });
});

describe('planLines', () => {
  /** The lines for a video in `source` whose CC menu shows `picked`. */
  const plan = (source: string, picked: string, outputs: string[], showPicked: boolean) =>
    planLines(source, picked, outputs, showPicked).map((line) => `${line.tag}${line.original ? ' (original)' : ''}`);

  it("shows the output languages in order, then the CC menu's", () => {
    expect(plan('de', 'de', ['en', 'fr'], true)).toEqual(['EN', 'FR', 'DE (original)']);
    expect(plan('de', 'de', ['en'], true)).toEqual(['EN', 'DE (original)']);
  });

  it("shows an auto-translation picked in the CC menu instead of the video's language", () => {
    expect(plan('de', 'ja', ['en'], true)).toEqual(['EN', 'JA']);
    expect(plan('de', 'ja', ['de'], true)).toEqual(['DE (original)', 'JA']);
    expect(plan('de', 'ja', ['ja', 'en'], true)).toEqual(['JA', 'EN']);
  });

  it("uses the video's own captions where it is one of the output languages", () => {
    expect(plan('de', 'de', ['en', 'de'], true)).toEqual(['EN', 'DE (original)']);
    expect(plan('de', 'de', ['de', 'en'], false)).toEqual(['DE (original)', 'EN']);
    expect(plan('en', 'en', ['en-GB'], true)).toEqual(['EN (original)']);
  });

  it("leaves the CC menu's language out when asked to", () => {
    expect(plan('de', 'de', ['en', 'fr'], false)).toEqual(['EN', 'FR']);
    expect(plan('de', 'ja', ['en'], false)).toEqual(['EN']);
  });

  it('shows each language once', () => {
    expect(plan('de', 'de', ['en', 'en-GB', 'fr'], true)).toEqual(['EN', 'FR', 'DE (original)']);
  });
});

describe('showsOnlyPicked', () => {
  it("is true when the lines are just what YouTube's CC menu shows", () => {
    expect(showsOnlyPicked([], 'de')).toBe(true);
    expect(showsOnlyPicked([{ code: 'de' }], 'de')).toBe(true);
    expect(showsOnlyPicked([{ code: 'ja' }], 'ja')).toBe(true);
    expect(showsOnlyPicked([{ code: 'de' }], 'ja')).toBe(false);
    expect(showsOnlyPicked([{ code: 'en' }, { code: 'de' }], 'de')).toBe(false);
  });
});

describe('mergeTracks: uploaded captions', () => {
  const merged = mergeTracks(manDe, manLines, options);

  it('is detected as captions without word timing', () => {
    expect(hasWordTiming(manDe)).toBe(false);
  });

  it('shows original and translation in the same caption, with the original timing', () => {
    expect(merged.events).toHaveLength(8);
    expect(merged.events[0]).toMatchObject({ tStartMs: 120, dDurationMs: 9200 });
    expect(merged.events[0]?.segs).toEqual([
      {
        utf8:
          '[DE] Der 1227 Human Eror Calendar ist endlich da. Bleib dran oder hol ihn dir direkt im Shop.\n' +
          '[EN] The 1227 Human Eror Calendar is finally here. Stay tuned or get it directly from the shop.',
      },
    ]);
  });

  it('cleans up the translation', () => {
    expect(shownAt(merged, 26000)).toContain('[EN] secret society, and decide to outsmart their overseers. Knowing');
    expect(shownAt(merged, 41000)).toContain('[EN] Science fiction? No, that actually happened recently.');
  });
});

describe('mergeTracks: auto-generated captions', () => {
  const merged = mergeTracks(asrDe, asrLines, options);

  it('is detected as word-timed', () => {
    expect(hasWordTiming(asrDe)).toBe(true);
  });

  it('grows both lines word by word', () => {
    expect(shownAt(merged, 2000)).toBe('[DE] Human\n[EN] Human');
    expect(shownAt(merged, 2600)).toBe('[DE] Human Era\n[EN] Human Era');
    expect(shownAt(merged, 3100)).toBe('[DE] Human Era Kalender\n[EN] Human Era calendar');
    expect(shownAt(merged, 5300)).toBe(
      '[DE] Human Era Kalender ist endlich da. Bleib\n[EN] Human Era calendar is finally here. Stay',
    );
  });

  it('keeps a finished line up for a moment before the next one replaces it', () => {
    // "Bleib" ends the line at 5200 ms and "dran" starts the next at 5500 ms.
    expect(shownAt(merged, 5900)).toBe(
      '[DE] Human Era Kalender ist endlich da. Bleib\n[EN] Human Era calendar is finally here. Stay',
    );
    // At 6000 ms the next line appears with the words spoken meanwhile.
    expect(shownAt(merged, 6000)).toBe('[DE] dran oder\n[EN] tuned or');
    expect(shownAt(merged, 7600)).toBe('[DE] dran oder hole ihn dir direkt im Shop.\n[EN] tuned or get it directly from the shop.');
  });

  it('joins a line YouTube left untranslated to the next one', () => {
    expect(shownAt(merged, 303500)).toBe(
      '[DE] sie die Testbedingungen oder die Aufgabe verändert oder die Antwort einfach\n' +
        '[EN] changing the test conditions or the task, or simply',
    );
    expect(shownAt(merged, 839500)).toBe(
      '[DE] einen Cloud-Computer [musik] mit richtiger Internetverbindung zu hacken.\n' +
        '[EN] hack a cloud computer [music] with a proper internet connection.',
    );
  });

  it('handles translations without word timing and strips invisible characters', () => {
    expect(shownAt(merged, 832500)).toBe('[DE] Informationen.\n[EN] information for that.');
    expect(shownAt(merged, 297000)).toBe('[DE] Was wenn die KI die Resultate z.B. nur\n[EN] What if the AI only makes the results');
  });

  it('never shows two captions at once', () => {
    const captions = textEvents(merged);
    captions.forEach((event, i) => {
      const previous = captions[i - 1];
      if (previous) expect(event.tStartMs).toBeGreaterThanOrEqual(eventEnd(previous));
      expect(event.dDurationMs).toBeGreaterThan(0);
    });
  });

  it('draws every caption into one centred window that lasts the whole track', () => {
    // A window of its own per caption would lose the position the viewer drags the box to.
    const [windowEvent, ...captions] = merged.events;
    expect(windowEvent).toEqual({ tStartMs: 0, dDurationMs: eventEnd(captions.at(-1)!), id: 1, wpWinPosId: 1, wsWinStyleId: 1 });
    expect(captions).toEqual(textEvents(merged));
    expect(captions.every((e) => e.wWinId === 1 && e.wpWinPosId === undefined && e.aAppend === undefined)).toBe(true);
    expect(merged.wpWinPositions?.[1]).toEqual({ apPoint: 7, ahHorPos: 50, avVerPos: 100 });
    expect(merged.wsWinStyles?.[1]).toEqual({ mhModeHint: 0, juJustifCode: 2 });
  });
});

describe('mergeTracks: line prefix', () => {
  it('starts each line with a dash instead of the language', () => {
    const uploaded = mergeTracks(manDe, manLines, { ...options, prefix: 'dash' });
    expect(uploaded.events[0]?.segs).toEqual([
      {
        utf8:
          '- Der 1227 Human Eror Calendar ist endlich da. Bleib dran oder hol ihn dir direkt im Shop.\n' +
          '- The 1227 Human Eror Calendar is finally here. Stay tuned or get it directly from the shop.',
      },
    ]);
    const auto = mergeTracks(asrDe, asrLines, { ...options, prefix: 'dash' });
    expect(shownAt(auto, 7600)).toBe('- dran oder hole ihn dir direkt im Shop.\n- tuned or get it directly from the shop.');
  });

  it('can show the lines without a prefix', () => {
    const uploaded = mergeTracks(manDe, manLines, { ...options, prefix: 'none' });
    expect(shownAt(uploaded, 120)).toBe(
      'Der 1227 Human Eror Calendar ist endlich da. Bleib dran oder hol ihn dir direkt im Shop.\n' +
        'The 1227 Human Eror Calendar is finally here. Stay tuned or get it directly from the shop.',
    );
    const auto = mergeTracks(asrDe, asrLines, { ...options, prefix: 'none' });
    expect(shownAt(auto, 2600)).toBe('Human Era\nHuman Era');
  });
});

describe('mergeTracks: auto-generated captions shown whole', () => {
  const streamed = mergeTracks(asrDe, asrLines, options);
  const merged = mergeTracks(asrDe, asrLines, { ...options, streamWords: false });
  const text = (event: { segs: { utf8?: string }[] }) => event.segs.map((seg) => seg.utf8).join('');

  it('shows each caption whole from its first word', () => {
    const first = '[DE] Human Era Kalender ist endlich da. Bleib\n[EN] Human Era calendar is finally here. Stay';
    expect(shownAt(merged, 2000)).toBe(first);
    expect(shownAt(merged, 5400)).toBe(first);
  });

  it('shows the next caption as soon as its first word is spoken', () => {
    // "dran" starts the second caption at 5500 ms.
    expect(shownAt(merged, 5500)).toBe('[DE] dran oder hole ihn dir direkt im Shop.\n[EN] tuned or get it directly from the shop.');
  });

  it('has one caption for each line the streamed version builds up to', () => {
    const captions = textEvents(merged);
    const streamedTexts = new Set(textEvents(streamed).map(text));
    expect(captions.every((event) => streamedTexts.has(text(event)))).toBe(true);
    expect(captions.every((event, i) => i === 0 || text(event) !== text(captions[i - 1]!))).toBe(true);
    expect(captions.length).toBeLessThan(textEvents(streamed).length);
  });

  it('never shows two captions at once, in the same window as streamed captions', () => {
    const captions = textEvents(merged);
    captions.forEach((event, i) => {
      const previous = captions[i - 1];
      if (previous) expect(event.tStartMs).toBeGreaterThanOrEqual(eventEnd(previous));
      expect(event.dDurationMs).toBeGreaterThan(0);
    });
    expect(merged.events[0]).toEqual({ tStartMs: 0, dDurationMs: eventEnd(captions.at(-1)!), id: 1, wpWinPosId: 1, wsWinStyleId: 1 });
    expect(captions.every((e) => e.wWinId === 1)).toBe(true);
    expect(merged.wsWinStyles).toEqual(streamed.wsWinStyles);
  });

  it('leaves uploaded captions as they are', () => {
    expect(mergeTracks(manDe, manLines, { ...options, streamWords: false })).toEqual(mergeTracks(manDe, manLines, options));
  });
});

describe('mergeTracks: spoken words lit up in a whole line', () => {
  const fill = mergeTracks(asrDe, asrLines, { ...options, streamStyle: 'fill' });
  const word = mergeTracks(asrDe, asrLines, { ...options, streamStyle: 'word' });
  const whole = mergeTracks(asrDe, asrLines, { ...options, streamWords: false });
  /** The caption at `ms` as text, with faded runs in {braces}. */
  const litAt = (track: Json3, ms: number) =>
    textEvents(track)
      .find((e) => e.tStartMs <= ms && ms < eventEnd(e))
      ?.segs.map((seg) => (seg.pPenId === 1 ? `{${seg.utf8}}` : seg.utf8))
      .join('');

  it('shows every line whole, with the words not yet spoken faded', () => {
    expect(litAt(fill, 2000)).toBe('[DE] Human{ Era Kalender ist endlich da. Bleib}\n[EN] Human{ Era calendar is finally here. Stay}');
    expect(litAt(fill, 3100)).toBe('[DE] Human Era Kalender{ ist endlich da. Bleib}\n[EN] Human Era calendar{ is finally here. Stay}');
    expect(litAt(fill, 5300)).toBe('[DE] Human Era Kalender ist endlich da. Bleib\n[EN] Human Era calendar is finally here. Stay');
    expect(litAt(fill, 7000)).toBe('[DE] dran oder hole ihn dir direkt{ im Shop.}\n[EN] tuned or get it directly from{ the shop.}');
  });

  it('can light up only the word being spoken, in every line', () => {
    expect(litAt(word, 2000)).toBe('[DE] Human{ Era Kalender ist endlich da. Bleib}\n[EN] Human{ Era calendar is finally here. Stay}');
    expect(litAt(word, 3100)).toBe('[DE] {Human Era} Kalender{ ist endlich da. Bleib}\n[EN] {Human Era} calendar{ is finally here. Stay}');
    expect(litAt(word, 7000)).toBe('[DE] {dran oder hole ihn dir} direkt{ im Shop.}\n[EN] {tuned or get it directly} from{ the shop.}');
  });

  it('shows the same text, line for line, as captions shown whole', () => {
    for (const ms of [2000, 3100, 5500, 7600, 303500, 839500]) {
      expect(shownAt(fill, ms)).toBe(shownAt(whole, ms));
      expect(shownAt(word, ms)).toBe(shownAt(whole, ms));
    }
  });

  it('adds the faded pen only for these styles', () => {
    expect(fill.pens).toEqual([{}, { foForeAlpha: 110 }]);
    expect(mergeTracks(asrDe, asrLines, options).pens).toEqual([{}]);
    expect(mergeTracks(asrDe, asrLines, { ...options, streamWords: false, streamStyle: 'fill' })).toEqual(whole);
  });

  it('leaves uploaded captions as they are', () => {
    expect(mergeTracks(manDe, manLines, { ...options, streamStyle: 'word' })).toEqual(mergeTracks(manDe, manLines, options));
  });
});

describe('mergeTracks: caption box position', () => {
  /** What the captions say and when, without where they go. */
  const content = (track: Json3) => track.events.map(({ tStartMs, dDurationMs, segs }) => ({ tStartMs, dDurationMs, segs }));
  const placed = (position: BoxPosition) => {
    const merged = mergeTracks(manDe, manLines, { ...options, position });
    return [merged.wpWinPositions?.[1], merged.wsWinStyles?.[1]];
  };

  it('leaves captions where YouTube puts them at bottom centre, the default', () => {
    expect(mergeTracks(manDe, manLines, { ...options, position: 'bottom-center' })).toEqual(mergeTracks(manDe, manLines, options));
    expect(mergeTracks(asrDe, asrLines, { ...options, position: 'bottom-center' })).toEqual(mergeTracks(asrDe, asrLines, options));
  });

  it('moves every uploaded caption to the chosen spot, changing nothing else', () => {
    const merged = mergeTracks(manDe, manLines, { ...options, position: 'top-center' });
    expect(merged.events.every((e) => e.wpWinPosId === 1 && e.wsWinStyleId === 1)).toBe(true);
    expect(content(merged)).toEqual(content(mergeTracks(manDe, manLines, options)));
  });

  it('anchors the box at that corner or edge, its text lined up with that side', () => {
    expect(placed('top-left')).toEqual([{ apPoint: 0, ahHorPos: 0, avVerPos: 0 }, { juJustifCode: 0 }]);
    expect(placed('top-center')).toEqual([{ apPoint: 1, ahHorPos: 50, avVerPos: 0 }, { juJustifCode: 2 }]);
    expect(placed('top-right')).toEqual([{ apPoint: 2, ahHorPos: 100, avVerPos: 0 }, { juJustifCode: 1 }]);
    expect(placed('bottom-left')).toEqual([{ apPoint: 6, ahHorPos: 0, avVerPos: 100 }, { juJustifCode: 0 }]);
    expect(placed('bottom-right')).toEqual([{ apPoint: 8, ahHorPos: 100, avVerPos: 100 }, { juJustifCode: 1 }]);
  });

  it('centres auto-captions in the middle like uploaded ones, and puts them in corners the same way', () => {
    const top = mergeTracks(asrDe, asrLines, { ...options, position: 'top-center' });
    expect(top.wpWinPositions?.[1]).toEqual({ apPoint: 1, ahHorPos: 50, avVerPos: 0 });
    expect(top.wsWinStyles?.[1]).toEqual({ mhModeHint: 0, juJustifCode: 2 });
    const corner = mergeTracks(asrDe, asrLines, { ...options, position: 'bottom-right' });
    expect(corner.wpWinPositions?.[1]).toEqual({ apPoint: 8, ahHorPos: 100, avVerPos: 100 });
    expect(corner.wsWinStyles?.[1]).toEqual({ mhModeHint: 0, juJustifCode: 1 });
    expect(content(corner)).toEqual(content(mergeTracks(asrDe, asrLines, options)));
  });
});

describe('mergeTracks: several languages', () => {
  const english: CaptionLine = { tag: 'EN', locale: 'en', translation: manEn };
  const englishAuto: CaptionLine = { tag: 'EN', locale: 'en', translation: asrEn };
  // A second translation: the English one again, under another tag.
  const otherAuto: CaptionLine = { tag: 'XX', locale: 'en', translation: asrEn };

  it('shows the lines in the order given', () => {
    const merged = mergeTracks(manDe, [english, { tag: 'DE' }]);
    expect(shownAt(merged, 120)).toBe(
      '[EN] The 1227 Human Eror Calendar is finally here. Stay tuned or get it directly from the shop.\n' +
        '[DE] Der 1227 Human Eror Calendar ist endlich da. Bleib dran oder hol ihn dir direkt im Shop.',
    );
  });

  it('streams every translation at the pace of the original', () => {
    const merged = mergeTracks(asrDe, [englishAuto, otherAuto, { tag: 'DE' }]);
    expect(shownAt(merged, 2600)).toBe('[EN] Human Era\n[XX] Human Era\n[DE] Human Era');
    expect(shownAt(merged, 7600)).toBe(
      '[EN] tuned or get it directly from the shop.\n' +
        '[XX] tuned or get it directly from the shop.\n' +
        '[DE] dran oder hole ihn dir direkt im Shop.',
    );
  });

  it('can leave the original out', () => {
    expect(shownAt(mergeTracks(manDe, [english]), 120)).toBe(
      '[EN] The 1227 Human Eror Calendar is finally here. Stay tuned or get it directly from the shop.',
    );
    const auto = mergeTracks(asrDe, [englishAuto]);
    expect(shownAt(auto, 2600)).toBe('[EN] Human Era');
    expect(shownAt(auto, 7600)).toBe('[EN] tuned or get it directly from the shop.');
    const captions = textEvents(auto);
    captions.forEach((event, i) => {
      const previous = captions[i - 1];
      if (previous) {
        expect(event.tStartMs).toBeGreaterThanOrEqual(eventEnd(previous));
        // A word that changes nothing on screen doesn't start a new caption.
        if (event.tStartMs === eventEnd(previous)) expect(event.segs).not.toEqual(previous.segs);
      }
      expect(event.segs[0]?.utf8).not.toContain('[DE]');
    });
  });
});

describe('mergeTracks: text direction', () => {
  const RLI = '\u2067';
  const LRI = '\u2066';
  const PDI = '\u2069';
  /** When the captions show and what they say, without the direction marks. */
  const unmarked = (track: Json3) =>
    track.events.map(({ tStartMs, dDurationMs, segs }) => ({
      tStartMs,
      dDurationMs,
      text: segs?.map((seg) => seg.utf8 ?? '').join('').replace(/[\u2066\u2067\u2069]/g, ''),
    }));

  it('leaves the direction to YouTube by default', () => {
    expect(mergeTracks(manDe, manLines, { direction: 'default' })).toEqual(mergeTracks(manDe, manLines, options));
    expect(mergeTracks(asrDe, asrLines, { direction: 'default' })).toEqual(mergeTracks(asrDe, asrLines, options));
  });

  it('marks every line to read right to left, or left to right, changing nothing else', () => {
    const rtl = mergeTracks(manDe, manLines, { direction: 'rtl' });
    expect(shownAt(rtl, 120)).toBe(
      `${RLI}[DE] Der 1227 Human Eror Calendar ist endlich da. Bleib dran oder hol ihn dir direkt im Shop.${PDI}\n` +
        `${RLI}[EN] The 1227 Human Eror Calendar is finally here. Stay tuned or get it directly from the shop.${PDI}`,
    );
    expect(unmarked(rtl)).toEqual(unmarked(mergeTracks(manDe, manLines, options)));
    const ltr = mergeTracks(asrDe, asrLines, { direction: 'ltr' });
    expect(shownAt(ltr, 2600)).toBe(`${LRI}[DE] Human Era${PDI}\n${LRI}[EN] Human Era${PDI}`);
    expect(unmarked(ltr)).toEqual(unmarked(mergeTracks(asrDe, asrLines, options)));
  });

  it('places captions the same whatever the direction', () => {
    for (const position of ['bottom-center', 'top-left', 'bottom-right'] as const) {
      for (const [original, lines] of [[manDe, manLines], [asrDe, asrLines]] as const) {
        const placement = (direction: TextDirection) => {
          const merged = mergeTracks(original, lines, { position, direction });
          return [merged.wpWinPositions, merged.wsWinStyles];
        };
        expect(placement('rtl')).toEqual(placement('default'));
        expect(placement('ltr')).toEqual(placement('default'));
      }
    }
  });
});
