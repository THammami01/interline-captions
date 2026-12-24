import { Mail } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { browser } from 'wxt/browser';
import {
  CODE_LENGTH,
  DEV_CODE,
  DEV_SIGN_IN,
  isValidEmail,
  normalizeEmail,
  resendWaitSeconds,
  sendCode,
  SignInError,
  verifyCode,
} from '@/lib/auth';
import { isGoogleSignInConfigured } from '@/lib/backend';
import { t } from '@/lib/i18n';
import { GOOGLE_SIGN_IN, type GoogleSignInMessage } from '@/lib/messages';
import { BackHeader } from './ui';

/** What to say when a code couldn't be sent. */
function sendFailure(error: unknown): string {
  switch (error instanceof SignInError ? error.problem : 'failed') {
    case 'unavailable':
      return t('sendUnavailable');
    case 'too-soon':
      return t('sendTooSoon');
    case 'bad-email':
      return t('sendBadEmail');
    case 'temporary-email':
      return t('sendTemporaryEmail');
    default:
      return t('sendFailed');
  }
}

/** What the sign-in form's boxes say was agreed to. */
export interface Consent {
  /** "Email me about updates": up to the user. */
  updates: boolean;
  /** "Email me sign-in codes": needed to sign in. */
  codes: boolean;
}

export const NO_CONSENT: Consent = { updates: false, codes: false };

interface EmailStepProps {
  initialEmail: string;
  initialConsent: Consent;
  /** Google sign-in was tried and didn't work. */
  googleFailed: boolean;
  onBack: () => void;
  onCodeSent: (email: string, emailUpdates: boolean) => void;
}

export function EmailStep({ initialEmail, initialConsent, googleFailed, onBack, onCodeSent }: EmailStepProps) {
  const [email, setEmail] = useState(initialEmail);
  const [consent, setConsent] = useState(initialConsent);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [googleError, setGoogleError] = useState(googleFailed ? t('googleFailed') : '');
  const [openingGoogle, setOpeningGoogle] = useState(false);
  const valid = isValidEmail(email);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || !consent.codes || sending) return;
    setSending(true);
    setError('');
    const address = normalizeEmail(email);
    try {
      await sendCode(address);
    } catch (failure) {
      setSending(false);
      setError(sendFailure(failure));
      return;
    }
    onCodeSent(address, consent.updates);
  }

  function continueWithGoogle() {
    setGoogleError('');
    setOpeningGoogle(true);
    // The background signs in, as this popup closes when Google's window opens.
    // Opened as a window of its own instead, the page stays: it's ready again
    // once Google's window has closed and given the focus back.
    window.addEventListener('focus', () => setOpeningGoogle(false), { once: true });
    const message: GoogleSignInMessage = { type: GOOGLE_SIGN_IN };
    browser.runtime.sendMessage(message).catch(() => {});
  }

  return (
    <main className="screen">
      <BackHeader title={t('signIn')} onBack={onBack} />
      {isGoogleSignInConfigured() && (
        <>
          <button type="button" className="button button-google" disabled={openingGoogle} onClick={continueWithGoogle}>
            <GoogleLogo />
            {openingGoogle ? t('openingGoogle') : t('continueWithGoogle')}
          </button>
          {googleError && (
            <p className="form-error" role="alert">
              {googleError}
            </p>
          )}
          <p className="or">{t('or')}</p>
        </>
      )}
      <p className="lede">
        {t('enterEmail')}
        <br />
        {t('willSendCode')}
      </p>
      <form className="form" onSubmit={submit}>
        <input
          className="input"
          type="email"
          placeholder="you@example.com"
          aria-label={t('email')}
          autoFocus
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <ConsentBoxes consent={consent} onChange={setConsent} />
        <button type="submit" className="button button-primary" disabled={!valid || !consent.codes || sending}>
          {sending ? t('sending') : t('sendCode')}
        </button>
      </form>
    </main>
  );
}

/** "Agree to all" in a box of its own, over the two choices it ticks. None starts ticked. */
function ConsentBoxes({ consent, onChange }: { consent: Consent; onChange: (next: Consent) => void }) {
  const all = consent.updates && consent.codes;
  const some = consent.updates || consent.codes;
  const allBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // Half-ticked while only one of the two is.
    if (allBox.current) allBox.current.indeterminate = some && !all;
  }, [some, all]);

  return (
    <div className="consent">
      <label className="consent-all">
        <input
          ref={allBox}
          type="checkbox"
          className="checkbox checkbox-big"
          checked={all}
          onChange={() => onChange({ updates: !all, codes: !all })}
        />
        {t('agreeToAll')}
      </label>
      <label className="consent-item">
        <input
          type="checkbox"
          className="checkbox"
          checked={consent.updates}
          onChange={(event) => onChange({ ...consent, updates: event.target.checked })}
        />
        <span>
          {t('emailUpdates')}
          <span className="consent-note">{t('unsubscribeAnytime')}</span>
        </span>
      </label>
      <label className="consent-item">
        <input
          type="checkbox"
          className="checkbox"
          checked={consent.codes}
          onChange={(event) => onChange({ ...consent, codes: event.target.checked })}
        />
        <span>{t('emailCodes')}</span>
      </label>
    </div>
  );
}

/** Google's "G", as its sign-in buttons show it. */
function GoogleLogo() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

interface CodeStepProps {
  email: string;
  /** When the last code was sent, in ms since the epoch. */
  sentAt: number;
  onBack: () => void;
  onResent: (sentAt: number) => void;
  /** Gets the account's email, as Supabase has it. */
  onVerified: (email: string) => void;
}

export function CodeStep({ email, sentAt, onBack, onResent, onVerified }: CodeStepProps) {
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const resendWait = useResendWait(sentAt);
  const input = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (code.length !== CODE_LENGTH || verifying) return;
    setVerifying(true);
    setError('');
    let verifiedEmail: string | null;
    try {
      verifiedEmail = await verifyCode(email, code);
    } catch (failure) {
      setVerifying(false);
      setError(
        failure instanceof SignInError && failure.problem === 'too-soon'
          ? t('tooManyTries')
          : t('checkFailed'),
      );
      return;
    }
    if (verifiedEmail) {
      onVerified(verifiedEmail);
      return;
    }
    setVerifying(false);
    setError(t('codeRejected'));
    // After the re-render that enables the input again.
    setTimeout(() => input.current?.select());
  }

  async function resend() {
    if (resendWait > 0 || resending) return;
    setResending(true);
    setError('');
    try {
      await sendCode(email);
      setCode('');
      onResent(Date.now());
    } catch (failure) {
      setError(sendFailure(failure));
    } finally {
      setResending(false);
    }
  }

  return (
    <main className="screen">
      <BackHeader title={t('signIn')} onBack={onBack} />
      <div className="check-email">
        <Mail size={29} />
        <h2>{t('checkYourEmail')}</h2>
        <p>{t('enterCodeSentTo', { n: CODE_LENGTH })}</p>
        <strong>{email}</strong>
        {DEV_SIGN_IN && <p>Development build: no email sent, use {DEV_CODE}.</p>}
      </div>
      <form className="form" onSubmit={submit}>
        <input
          ref={input}
          className="input input-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder={'0'.repeat(CODE_LENGTH)}
          aria-label={t('codeLabel', { n: CODE_LENGTH })}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'code-error' : undefined}
          maxLength={CODE_LENGTH}
          autoFocus
          disabled={verifying}
          value={code}
          onChange={(event) => {
            setCode(event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH));
            setError('');
          }}
        />
        {error && (
          <p id="code-error" className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="button button-primary" disabled={code.length !== CODE_LENGTH || verifying}>
          {verifying ? t('verifying') : t('verify')}
        </button>
      </form>
      <button type="button" className="text-button" onClick={resend} disabled={resendWait > 0 || resending}>
        {resending ? t('sending') : resendWait > 0 ? t('resendIn', { s: resendWait }) : t('resendCode')}
      </button>
    </main>
  );
}

/** Seconds until another code can be sent, counting down. */
function useResendWait(sentAt: number): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (resendWaitSeconds(sentAt, time) === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [sentAt]);
  return resendWaitSeconds(sentAt, now);
}
