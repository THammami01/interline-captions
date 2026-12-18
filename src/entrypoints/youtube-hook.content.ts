import { defineContentScript } from 'wxt/utils/define-content-script';
import { installCaptionHook } from '@/lib/captions/hook';

// Runs in YouTube's own JavaScript world, before the player loads, so it can
// answer the player's caption requests. No extension APIs are available here.
export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  runAt: 'document_start',
  world: 'MAIN',
  main() {
    installCaptionHook();
  },
});
