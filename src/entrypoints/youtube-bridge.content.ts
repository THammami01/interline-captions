import { defineContentScript } from 'wxt/utils/define-content-script';
import { DEFAULT_CAPTION_SETTINGS, SETTINGS_ATTRIBUTE, SETTINGS_EVENT, type CaptionSettings } from '@/lib/bridge';
import { outputLanguage, prefixStyle, streamWords, type StoredItem } from '@/lib/storage';

// Passes the caption settings from extension storage to the caption hook in
// YouTube's page, now and whenever they are changed in the popup.
export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  runAt: 'document_start',
  noScriptStartedPostMessage: true,
  async main() {
    const settings: CaptionSettings = { ...DEFAULT_CAPTION_SETTINGS };
    let loaded = false;
    const publish = () => {
      if (!loaded) return;
      document.documentElement.setAttribute(SETTINGS_ATTRIBUTE, JSON.stringify(settings));
      document.dispatchEvent(new CustomEvent(SETTINGS_EVENT));
    };
    const follow = async <K extends keyof CaptionSettings>(key: K, item: StoredItem<CaptionSettings[K]>) => {
      item.watch((value) => {
        settings[key] = value;
        publish();
      });
      settings[key] = await item.get();
    };

    await Promise.all([
      follow('outputLanguage', outputLanguage),
      follow('prefix', prefixStyle),
      follow('streamWords', streamWords),
    ]);
    loaded = true;
    publish();
  },
});
