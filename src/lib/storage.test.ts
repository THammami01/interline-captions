import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  account,
  captionPosition,
  migrateStorage,
  outputLanguages,
  prefixStyle,
  resetItems,
  showCcLanguage,
  streamWords,
  textDirection,
} from './storage';

describe('resetItems', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  it('puts the items back to their defaults and leaves the rest alone', async () => {
    await outputLanguages.set(['fr', 'de']);
    await captionPosition.set('top-left');
    await account.set({ email: 'alex@example.com' });
    await resetItems([outputLanguages, captionPosition]);
    expect(await outputLanguages.get()).toEqual(['en']);
    expect(await captionPosition.get()).toBe('bottom-center');
    expect(await account.get()).toEqual({ email: 'alex@example.com' });
  });

  it('changes them in one write, so YouTube tabs reload their captions once', async () => {
    await prefixStyle.set('dash');
    await streamWords.set(false);
    await showCcLanguage.set(false);
    await textDirection.set('rtl');
    let writes = 0;
    fakeBrowser.storage.onChanged.addListener(() => writes++);
    await resetItems([outputLanguages, showCcLanguage, prefixStyle, textDirection, streamWords, captionPosition]);
    expect(writes).toBe(1);
  });

  it('tells watchers the default', async () => {
    await streamWords.set(false);
    const seen: boolean[] = [];
    streamWords.watch((value) => seen.push(value));
    await resetItems([streamWords]);
    expect(seen).toEqual([true]);
  });
});

describe('migrateStorage', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  it('turns the single output language of earlier versions into Language 1', async () => {
    await fakeBrowser.storage.local.set({ outputLanguage: 'de' });
    await migrateStorage();
    expect(await outputLanguages.get()).toEqual(['de']);
    expect(await fakeBrowser.storage.local.get('outputLanguage')).toEqual({});
  });

  it('keeps languages picked since', async () => {
    await fakeBrowser.storage.local.set({ outputLanguage: 'de', outputLanguages: ['fr', 'es'] });
    await migrateStorage();
    expect(await outputLanguages.get()).toEqual(['fr', 'es']);
    expect(await fakeBrowser.storage.local.get('outputLanguage')).toEqual({});
  });

  it('changes nothing when there is nothing to move', async () => {
    let writes = 0;
    fakeBrowser.storage.onChanged.addListener(() => writes++);
    await migrateStorage();
    expect(writes).toBe(0);
    expect(await outputLanguages.get()).toEqual(['en']);
  });
});
