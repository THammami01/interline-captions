import { defineContentScript } from 'wxt/utils/define-content-script';
import { LANGUAGE_ATTRIBUTE, LANGUAGE_EVENT } from '@/lib/bridge';
import { outputLanguage } from '@/lib/storage';

// Passes the output language from extension storage to the caption hook in
// YouTube's page, now and whenever it is changed in the popup.
export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  runAt: 'document_start',
  noScriptStartedPostMessage: true,
  async main() {
    const publish = (language: string) => {
      document.documentElement.setAttribute(LANGUAGE_ATTRIBUTE, language);
      document.dispatchEvent(new CustomEvent(LANGUAGE_EVENT));
    };
    publish(await outputLanguage.get());
    outputLanguage.watch(publish);
  },
});
