import { createClient, type SupabaseClient, type SupportedStorage } from '@supabase/supabase-js';
import { browser } from 'wxt/browser';

/**
 * Interline's Supabase project: it emails the sign-in codes, checks them and
 * keeps the list of accounts. These values ship inside every copy of the
 * extension, as Supabase intends; what they allow is set in the project.
 * Project Settings → Data API gives the URL, Project Settings → API Keys the key.
 */
export const SUPABASE_URL: string = 'https://fdmtywouojjgzdcqoguz.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY: string = 'sb_publishable_628TPOi4uxyQoDc3CypUzA_JzXsmVMP';

/**
 * The client ID of the Google OAuth client ("Web application") behind
 * "Continue with Google". Its authorized redirect URIs are
 * https://<extension ID>.chromiumapp.org/ for every ID the extension runs
 * under: the Chrome Web Store's and the unpacked build's.
 *
 * Empty for now: Google sign-in is off, and the popup shows no Google button.
 * To turn it on, also add 'identity' back to the manifest's permissions in
 * wxt.config.ts: Google's sign-in window needs it. The sign-in form's consent
 * boxes don't cover Google's button yet: make them apply to it too. Add
 * Google to PRIVACY.md as well, as a party that handles sign-in data.
 */
export const GOOGLE_CLIENT_ID: string = '';

export function isBackendConfigured(): boolean {
  return SUPABASE_URL !== '' && SUPABASE_PUBLISHABLE_KEY !== '';
}

export function isGoogleSignInConfigured(): boolean {
  return isBackendConfigured() && GOOGLE_CLIENT_ID !== '';
}

/** Keeps Supabase's session in the extension's storage, which the popup and the background share. */
const extensionStorage: SupportedStorage = {
  async getItem(key) {
    const value = (await browser.storage.local.get(key))[key];
    return typeof value === 'string' ? value : null;
  },
  async setItem(key, value) {
    await browser.storage.local.set({ [key]: value });
  },
  async removeItem(key) {
    await browser.storage.local.remove(key);
  },
};

let client: SupabaseClient | undefined;

/** The Supabase client. Only for use once isBackendConfigured(). */
export function supabase(): SupabaseClient {
  client ??= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      // A popup previewed as a plain web page uses the page's own storage.
      storage: browser?.storage?.local ? extensionStorage : undefined,
      persistSession: true,
      // The session is only used to sign out, and nothing stays running to refresh it.
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return client;
}
