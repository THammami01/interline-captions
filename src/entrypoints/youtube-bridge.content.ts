import { defineContentScript } from 'wxt/utils/define-content-script';
import { DEFAULT_CAPTION_SETTINGS, SETTINGS_ATTRIBUTE, SETTINGS_EVENT, type CaptionSettings } from '@/lib/bridge';
import {
  account,
  captionPosition,
  enabled,
  outputLanguages,
  prefixStyle,
  showCcLanguage,
  streamStyle,
  streamWords,
  textDirection,
  type StoredItem,
} from '@/lib/storage';

// Passes the caption settings from extension storage to the caption hook in
// YouTube's page, now and whenever they are changed in the popup.
export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  runAt: 'document_start',
  noScriptStartedPostMessage: true,
  async main() {
    const settings: CaptionSettings = { ...DEFAULT_CAPTION_SETTINGS };
    let loaded = false;
    let queued = false;
    // Settings that change together (Reset to defaults) go out in one write,
    // so the hook reloads the captions once.
    const publish = () => {
      if (!loaded || queued) return;
      queued = true;
      setTimeout(() => {
        queued = false;
        document.documentElement.setAttribute(SETTINGS_ATTRIBUTE, JSON.stringify(settings));
        document.dispatchEvent(new CustomEvent(SETTINGS_EVENT));
      });
    };
    const follow = async <T,>(item: StoredItem<T>, apply: (value: T) => void) => {
      item.watch((value) => {
        apply(value);
        publish();
      });
      apply(await item.get());
    };

    await Promise.all([
      follow(enabled, (value) => (settings.enabled = value)),
      follow(outputLanguages, (value) => (settings.outputLanguages = value)),
      follow(showCcLanguage, (value) => (settings.showCcLanguage = value)),
      follow(prefixStyle, (value) => (settings.prefix = value)),
      follow(textDirection, (value) => (settings.direction = value)),
      follow(streamWords, (value) => (settings.streamWords = value)),
      follow(streamStyle, (value) => (settings.streamStyle = value)),
      follow(captionPosition, (value) => (settings.position = value)),
      follow(account, (value) => (settings.signedIn = value !== null)),
    ]);
    loaded = true;
    publish();
  },
});
