import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { OPEN_SIGN_IN, type OpenSignInMessage } from '@/lib/messages';
import { createSignInButton, loadSignInButtonFont, placeSignInButton } from '@/lib/sign-in-button';
import { account, enabled } from '@/lib/storage';

// Shows "Sign in for multi-language captions" at the top right of the video
// while nobody is signed in and Interline is on. Clicking it opens the popup at
// the sign-in form.
export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  async main(ctx) {
    const button = createSignInButton(() => {
      if (ctx.isInvalid) return; // the extension was reloaded; this page has to be refreshed
      const message: OpenSignInMessage = { type: OPEN_SIGN_IN };
      browser.runtime.sendMessage(message).catch(() => {});
    });

    let signedIn = (await account.get()) !== null;
    let on = await enabled.get();
    // YouTube changes pages without reloading, and builds its player some time
    // after the page loads; checking every second covers both.
    const update = () => {
      const player = on && !signedIn && location.pathname === '/watch' ? document.querySelector('#movie_player') : null;
      if (!player) {
        button.remove();
        return;
      }
      loadSignInButtonFont(browser.runtime.getURL('/fonts/jetbrains-mono.woff2'));
      placeSignInButton(button, player);
    };

    ctx.onInvalidated(
      account.watch((value) => {
        signedIn = value !== null;
        update();
      }),
    );
    ctx.onInvalidated(
      enabled.watch((value) => {
        on = value;
        update();
      }),
    );
    ctx.onInvalidated(() => button.remove());
    ctx.addEventListener(document, 'yt-navigate-finish', update);
    ctx.setInterval(update, 1000);
    update();
  },
});
