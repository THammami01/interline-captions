import { describe, expect, it } from 'vitest';
import type { BoxPosition } from '../settings';
import fixture from './__fixtures__/kurzgesagt-ki.json';
import { eventEnd, textEvents, type Json3 } from './json3';
import { isSameLanguage, languageTag, languageTags } from './language';
import { hasWordTiming, mergeTracks } from './merge';
import { cleanText, createRevealer } from './text';

const asrDe = fixture.asrDe as Json3;
const asrEn = fixture.asrEn as Json3;
const manDe = fixture.manDe as Json3;
const manEn = fixture.manEn as Json3;
const options = { sourceTag: 'DE', targetTag: 'EN', targetLocale: 'en' };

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
    expect(languageTags('de', 'en')).toEqual({ source: 'DE', target: 'EN' });
    expect(languageTags('iw', 'en')).toEqual({ source: 'HE', target: 'EN' });
    expect(languageTags('pt-BR', 'en')).toEqual({ source: 'PT', target: 'EN' });
    expect(languageTags('zh-Hans', 'zh-Hant')).toEqual({ source: 'ZH-HANS', target: 'ZH-HANT' });
  });
});

describe('mergeTracks: uploaded captions', () => {
  const merged = mergeTracks(manDe, manEn, options);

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
  const merged = mergeTracks(asrDe, asrEn, options);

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

  it('draws every caption into one left-anchored window that lasts the whole track, as YouTube does', () => {
    // A window of its own per caption would lose the position the viewer drags the box to.
    const [windowEvent, ...captions] = merged.events;
    expect(windowEvent).toEqual({ tStartMs: 0, dDurationMs: eventEnd(captions.at(-1)!), id: 1, wpWinPosId: 1, wsWinStyleId: 1 });
    expect(captions).toEqual(textEvents(merged));
    expect(captions.every((e) => e.wWinId === 1 && e.wpWinPosId === undefined && e.aAppend === undefined)).toBe(true);
    expect(merged.wpWinPositions?.[1]).toEqual({ apPoint: 6, ahHorPos: 20, avVerPos: 100 });
    expect(merged.wsWinStyles?.[1]).toEqual({ mhModeHint: 0, juJustifCode: 0 });
  });
});

describe('mergeTracks: line prefix', () => {
  it('starts each line with a dash instead of the language', () => {
    const uploaded = mergeTracks(manDe, manEn, { ...options, prefix: 'dash' });
    expect(uploaded.events[0]?.segs).toEqual([
      {
        utf8:
          '- Der 1227 Human Eror Calendar ist endlich da. Bleib dran oder hol ihn dir direkt im Shop.\n' +
          '- The 1227 Human Eror Calendar is finally here. Stay tuned or get it directly from the shop.',
      },
    ]);
    const auto = mergeTracks(asrDe, asrEn, { ...options, prefix: 'dash' });
    expect(shownAt(auto, 7600)).toBe('- dran oder hole ihn dir direkt im Shop.\n- tuned or get it directly from the shop.');
  });

  it('can show the lines without a prefix', () => {
    const uploaded = mergeTracks(manDe, manEn, { ...options, prefix: 'none' });
    expect(shownAt(uploaded, 120)).toBe(
      'Der 1227 Human Eror Calendar ist endlich da. Bleib dran oder hol ihn dir direkt im Shop.\n' +
        'The 1227 Human Eror Calendar is finally here. Stay tuned or get it directly from the shop.',
    );
    const auto = mergeTracks(asrDe, asrEn, { ...options, prefix: 'none' });
    expect(shownAt(auto, 2600)).toBe('Human Era\nHuman Era');
  });
});

describe('mergeTracks: auto-generated captions shown whole', () => {
  const streamed = mergeTracks(asrDe, asrEn, options);
  const merged = mergeTracks(asrDe, asrEn, { ...options, streamWords: false });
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
    expect(mergeTracks(manDe, manEn, { ...options, streamWords: false })).toEqual(mergeTracks(manDe, manEn, options));
  });
});

describe('mergeTracks: caption box position', () => {
  /** What the captions say and when, without where they go. */
  const content = (track: Json3) => track.events.map(({ tStartMs, dDurationMs, segs }) => ({ tStartMs, dDurationMs, segs }));
  const placed = (position: BoxPosition) => {
    const merged = mergeTracks(manDe, manEn, { ...options, position });
    return [merged.wpWinPositions?.[1], merged.wsWinStyles?.[1]];
  };

  it('leaves captions where YouTube puts them at bottom centre, the default', () => {
    expect(mergeTracks(manDe, manEn, { ...options, position: 'bottom-center' })).toEqual(mergeTracks(manDe, manEn, options));
    expect(mergeTracks(asrDe, asrEn, { ...options, position: 'bottom-center' })).toEqual(mergeTracks(asrDe, asrEn, options));
  });

  it('moves every uploaded caption to the chosen spot, changing nothing else', () => {
    const merged = mergeTracks(manDe, manEn, { ...options, position: 'top-center' });
    expect(merged.events.every((e) => e.wpWinPosId === 1 && e.wsWinStyleId === 1)).toBe(true);
    expect(content(merged)).toEqual(content(mergeTracks(manDe, manEn, options)));
  });

  it('anchors the box at that corner or edge, its text lined up with that side', () => {
    expect(placed('top-left')).toEqual([{ apPoint: 0, ahHorPos: 0, avVerPos: 0 }, { juJustifCode: 0 }]);
    expect(placed('top-center')).toEqual([{ apPoint: 1, ahHorPos: 50, avVerPos: 0 }, { juJustifCode: 2 }]);
    expect(placed('top-right')).toEqual([{ apPoint: 2, ahHorPos: 100, avVerPos: 0 }, { juJustifCode: 1 }]);
    expect(placed('bottom-left')).toEqual([{ apPoint: 6, ahHorPos: 0, avVerPos: 100 }, { juJustifCode: 0 }]);
    expect(placed('bottom-right')).toEqual([{ apPoint: 8, ahHorPos: 100, avVerPos: 100 }, { juJustifCode: 1 }]);
  });

  it('keeps auto-captions in the middle column growing to the right, as YouTube does', () => {
    const top = mergeTracks(asrDe, asrEn, { ...options, position: 'top-center' });
    expect(top.wpWinPositions?.[1]).toEqual({ apPoint: 0, ahHorPos: 20, avVerPos: 0 });
    expect(top.wsWinStyles?.[1]).toEqual({ mhModeHint: 0, juJustifCode: 0 });
    const corner = mergeTracks(asrDe, asrEn, { ...options, position: 'bottom-right' });
    expect(corner.wpWinPositions?.[1]).toEqual({ apPoint: 8, ahHorPos: 100, avVerPos: 100 });
    expect(corner.wsWinStyles?.[1]).toEqual({ mhModeHint: 0, juJustifCode: 1 });
    expect(content(corner)).toEqual(content(mergeTracks(asrDe, asrEn, options)));
  });
});
