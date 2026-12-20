import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { isOpenSignIn } from '@/lib/messages';
import { migrateStorage, signInRequested } from '@/lib/storage';

/** A double click on the button asks twice; the second ask would find the popup open already. */
const REPEAT_WINDOW_MS = 1000;

// Opens the popup at the sign-in form when the button on a video is clicked.
export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => void migrateStorage());

  let lastAsked = 0;
  browser.runtime.onMessage.addListener((message: unknown, sender) => {
    if (sender.id !== browser.runtime.id || !isOpenSignIn(message)) return;
    const now = Date.now();
    if (now - lastAsked < REPEAT_WINDOW_MS) return;
    lastAsked = now;
    void openSignIn(sender.tab?.windowId);
  });
});

async function openSignIn(windowId: number | undefined): Promise<void> {
  await signInRequested.set(true);
  try {
    await browser.action.openPopup(windowId === undefined ? {} : { windowId });
  } catch {
    // Chrome can refuse, for example when that window isn't focused. A small
    // window with the same page works everywhere.
    await browser.windows.create({
      type: 'popup',
      url: browser.runtime.getURL('/popup.html'),
      width: 360,
      height: 560,
      focused: true,
    });
  }
}
