/**
 * "Continue with Google": Google signs the user in, in a window of its own,
 * and hands back an ID token that Interline's Supabase project accepts.
 */
import { browser } from 'wxt/browser';
import { SignInError } from './auth';
import { GOOGLE_CLIENT_ID, isGoogleSignInConfigured, supabase } from './backend';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';

/** Google's sign-in page, asking for an ID token that carries `hashedNonce`, sent back to `redirectUri`. */
export function googleAuthUrl(clientId: string, redirectUri: string, hashedNonce: string): string {
  const url = new URL(GOOGLE_AUTH_URL);
  url.search = new URLSearchParams({
    client_id: clientId,
    response_type: 'id_token',
    redirect_uri: redirectUri,
    scope: 'openid email profile',
    nonce: hashedNonce,
    // Lets someone with several Google accounts pick one.
    prompt: 'select_account',
  }).toString();
  return url.href;
}

/** The ID token in the address Google sent the browser back to. */
export function idTokenFrom(redirectedTo: string): string {
  const params = new URLSearchParams(new URL(redirectedTo).hash.slice(1));
  const token = params.get('id_token');
  if (!token) throw new SignInError('failed', { cause: params.get('error') ?? 'Google sent no ID token' });
  return token;
}

/** A random value that Google writes into the ID token, so that a token can't be replayed. */
export function randomNonce(): string {
  return hex(crypto.getRandomValues(new Uint8Array(32)));
}

/** SHA-256 in lower-case hex: Google gets the nonce hashed, the way Supabase compares it. */
export async function sha256Hex(text: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Signs in with Google, then with Supabase, and gives the account's email.
 * Runs in the background: the popup closes as soon as Google's window takes
 * focus. Fails with 'cancelled' when that window is closed without signing
 * in. Chrome gives the same error when Google's page shows an error of its own.
 */
export async function signInWithGoogle(): Promise<string> {
  if (!isGoogleSignInConfigured()) throw new SignInError('unavailable');
  const nonce = randomNonce();
  let redirectedTo: string | undefined;
  try {
    redirectedTo = await browser.identity.launchWebAuthFlow({
      url: googleAuthUrl(GOOGLE_CLIENT_ID, browser.identity.getRedirectURL(), await sha256Hex(nonce)),
      interactive: true,
    });
  } catch (error) {
    throw new SignInError('cancelled', { cause: error });
  }
  if (!redirectedTo) throw new SignInError('cancelled');

  const { data, error } = await supabase().auth.signInWithIdToken({
    provider: 'google',
    token: idTokenFrom(redirectedTo),
    nonce,
  });
  if (error || !data.user?.email) throw new SignInError('failed', { cause: error ?? 'No email on the account' });
  return data.user.email;
}
