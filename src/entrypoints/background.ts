import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { SignInError } from '@/lib/auth';
import { signInWithGoogle } from '@/lib/google-sign-in';
import { isGoogleSignIn, isOpenSignIn } from '@/lib/messages';
import { account, googleSignInFailed, migrateStorage, pendingSignIn, signInRequested } from '@/lib/storage';

/** A double click on the button asks twice; the second ask would find the popup open already. */
const REPEAT_WINDOW_MS = 1000;

// Opens the popup at the sign-in form when the button on a video is clicked,
// and runs "Continue with Google" for the popup, which closes as soon as
// Google's window opens.
export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => void migrateStorage());

  let lastAsked = 0;
  let signingIn = false;
  browser.runtime.onMessage.addListener((message: unknown, sender) => {
    if (sender.id !== browser.runtime.id) return;
    if (isOpenSignIn(message)) {
      const now = Date.now();
      if (now - lastAsked < REPEAT_WINDOW_MS) return;
      lastAsked = now;
      void openSignIn(sender.tab?.windowId);
    } else if (isGoogleSignIn(message) && sender.url?.startsWith(browser.runtime.getURL('/')) && !signingIn) {
      signingIn = true;
      void googleSignIn().finally(() => (signingIn = false));
    }
  });
});

/** Signs in with Google, then shows the popup: signed in, or back at the sign-in form saying it didn't work. */
async function googleSignIn(): Promise<void> {
  let email: string;
  try {
    email = await signInWithGoogle();
  } catch (error) {
    if (error instanceof SignInError && error.problem === 'cancelled') return;
    console.error('[interline] Google sign-in', error);
    await googleSignInFailed.set(true);
    await openSignIn(undefined);
    return;
  }
  await account.set({ email });
  await pendingSignIn.set(null);
  await openPopup(undefined);
}

async function openSignIn(windowId: number | undefined): Promise<void> {
  await signInRequested.set(true);
  if (await openPopup(windowId)) return;
  // A small window with the same page works everywhere.
  await browser.windows.create({
    type: 'popup',
    url: browser.runtime.getURL('/popup.html'),
    width: 360,
    height: 560,
    focused: true,
  });
}

/** Opens the toolbar popup. Chrome can refuse, for example when the window isn't focused. */
async function openPopup(windowId: number | undefined): Promise<boolean> {
  try {
    await browser.action.openPopup(windowId === undefined ? {} : { windowId });
    return true;
  } catch {
    return false;
  }
}
