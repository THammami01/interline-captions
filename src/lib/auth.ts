/**
 * Sign-in with a code sent by email. Interline's Supabase project (see
 * backend.ts) emails the codes, checks them and keeps the accounts; Google
 * sign-in is in google-sign-in.ts.
 */
import type { AuthError } from '@supabase/supabase-js';
import { isBackendConfigured, supabase } from './backend';
import { t, uiLanguage } from './i18n';

/** Digits in a sign-in code: Supabase's "Email OTP Length", set to 8. */
export const CODE_LENGTH = 8;
/**
 * How long a sent code stays usable: Supabase's "Email OTP expiration", set to
 * 600 seconds to match. Until then, the popup reopens at the code.
 */
export const CODE_LIFETIME_MS = 10 * 60 * 1000;
/** How long to wait before another code can be asked for. Supabase allows one a minute. */
export const RESEND_AFTER_MS = 60 * 1000;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** An email as it is stored and sent: trimmed and in lower case. */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  return EMAIL_PATTERN.test(normalizeEmail(raw));
}

/** Whether a code sent at `sentAt` can still be entered. */
export function isCodeAlive(sentAt: number, now = Date.now()): boolean {
  return now >= sentAt && now - sentAt < CODE_LIFETIME_MS;
}

/** Whole seconds until another code can be sent; 0 once it can. */
export function resendWaitSeconds(sentAt: number, now = Date.now()): number {
  const left = sentAt + RESEND_AFTER_MS - now;
  return Math.min(RESEND_AFTER_MS / 1000, Math.max(0, Math.ceil(left / 1000)));
}

/**
 * Why signing in didn't work: it isn't set up in this build, a code was asked
 * for too soon after the last, the address was refused, the user closed
 * Google's window, or anything else.
 */
export type SignInProblem = 'unavailable' | 'too-soon' | 'bad-email' | 'temporary-email' | 'cancelled' | 'failed';

export class SignInError extends Error {
  constructor(
    readonly problem: SignInProblem,
    options?: ErrorOptions,
  ) {
    super(`Sign-in didn't work: ${problem}`, options);
    this.name = 'SignInError';
  }
}

function problemOf(error: AuthError): SignInProblem {
  if (error.status === 429) return 'too-soon';
  if (error.code === 'email_address_invalid') return 'bad-email';
  // The sign-up check in supabase/block-temporary-emails.sql answers 403.
  if (error.status === 403) return 'temporary-email';
  return 'failed';
}

/**
 * Development builds (`npm run dev`, `npm run build:dev`) skip Supabase: no
 * email goes out, and this code signs in any address. Store builds are made
 * in production mode, where this is false and the bundler drops the bypass.
 */
export const DEV_SIGN_IN = import.meta.env.MODE === 'development';
export const DEV_CODE = '0'.repeat(CODE_LENGTH);

/** Emails a new sign-in code to `email`, making an account for it the first time. */
export async function sendCode(email: string): Promise<void> {
  if (DEV_SIGN_IN) return;
  if (!isBackendConfigured()) throw new SignInError('unavailable');
  const { error } = await supabase().auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error) throw new SignInError(problemOf(error), { cause: error });
}

/**
 * Checks `code` against the last one sent to `email`. Gives the account's
 * email when it matches, and null when the code is wrong or has expired.
 */
export async function verifyCode(email: string, code: string): Promise<string | null> {
  if (DEV_SIGN_IN) return code === DEV_CODE ? email : null;
  if (!isBackendConfigured()) throw new SignInError('unavailable');
  const { data, error } = await supabase().auth.verifyOtp({ email, token: code, type: 'email' });
  if (error) {
    // Supabase answers a wrong or expired code with 403.
    const refused = error.status !== undefined && error.status >= 400 && error.status < 500 && error.status !== 429;
    if (refused) return null;
    throw new SignInError(problemOf(error), { cause: error });
  }
  return data.user?.email ?? email;
}

/**
 * The words next to the updates box, as the user saw them (in the interface's
 * language), saved with each consent as a record of what was agreed to.
 */
export function updatesConsentText(): string {
  return t('emailUpdates');
}

/** How long saving a consent may take before signing in goes ahead without it. */
const CONSENT_TIMEOUT_MS = 5000;

/**
 * Notes on the signed-in account that its owner agreed to emails about
 * updates: when, and to which words. Gives whether it was saved. Signing in
 * goes ahead either way; an account without the note just isn't emailed.
 */
export async function recordUpdatesConsent(): Promise<boolean> {
  if (DEV_SIGN_IN || !isBackendConfigured()) return false;
  const data = {
    email_updates: true,
    email_updates_agreed_at: new Date().toISOString(),
    email_updates_wording: updatesConsentText(),
    email_updates_language: uiLanguage(),
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), CONSENT_TIMEOUT_MS);
  });
  try {
    const saved = supabase()
      .auth.updateUser({ data })
      .then(({ error }) => !error);
    return await Promise.race([saved, timeout]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Ends this browser's session with Supabase. Signing out of Interline goes ahead even if this fails. */
export async function endSession(): Promise<void> {
  if (DEV_SIGN_IN || !isBackendConfigured()) return;
  try {
    await supabase().auth.signOut({ scope: 'local' });
  } catch {
    // Offline, say: the session just stays unused.
  }
}
