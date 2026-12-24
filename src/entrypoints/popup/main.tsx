import '@fontsource-variable/jetbrains-mono';
import './style.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { browser } from 'wxt/browser';
import { applyUiLanguage, setPreviewMessages } from '@/lib/i18n';
import { App } from './App';

/**
 * Opened as a plain web page (a design preview), Chrome's i18n isn't there:
 * `?lang=de` shows the popup in that language, from the built _locales folder.
 */
async function loadPreviewLanguage(): Promise<void> {
  if (typeof browser?.i18n?.getMessage === 'function') return;
  const language = new URLSearchParams(location.search).get('lang');
  if (!language) return;
  try {
    const response = await fetch(`/_locales/${encodeURIComponent(language)}/messages.json`);
    if (response.ok) setPreviewMessages(await response.json());
  } catch {
    // English, then.
  }
}

void loadPreviewLanguage().then(() => {
  applyUiLanguage(document.documentElement);
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
