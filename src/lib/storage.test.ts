import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { account, captionPosition, outputLanguage, prefixStyle, resetItems, streamWords } from './storage';

describe('resetItems', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  it('puts the items back to their defaults and leaves the rest alone', async () => {
    await outputLanguage.set('fr');
    await captionPosition.set('top-left');
    await account.set({ email: 'alex@example.com' });
    await resetItems([outputLanguage, captionPosition]);
    expect(await outputLanguage.get()).toBe(outputLanguage.fallback);
    expect(await captionPosition.get()).toBe('bottom-center');
    expect(await account.get()).toEqual({ email: 'alex@example.com' });
  });

  it('changes them in one write, so YouTube tabs reload their captions once', async () => {
    await prefixStyle.set('dash');
    await streamWords.set(false);
    let writes = 0;
    fakeBrowser.storage.onChanged.addListener(() => writes++);
    await resetItems([outputLanguage, prefixStyle, streamWords, captionPosition]);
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
