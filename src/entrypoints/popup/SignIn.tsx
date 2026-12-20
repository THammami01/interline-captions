import { Mail } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CODE_LENGTH, isValidEmail, normalizeEmail, resendWaitSeconds, sendCode, verifyCode } from '@/lib/auth';
import { BackHeader } from './ui';

interface EmailStepProps {
  initialEmail: string;
  onBack: () => void;
  onCodeSent: (email: string) => void;
}

export function EmailStep({ initialEmail, onBack, onCodeSent }: EmailStepProps) {
  const [email, setEmail] = useState(initialEmail);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const valid = isValidEmail(email);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || sending) return;
    setSending(true);
    setError('');
    const address = normalizeEmail(email);
    try {
      await sendCode(address);
    } catch {
      setSending(false);
      setError("Couldn't send the code. Try again.");
      return;
    }
    onCodeSent(address);
  }

  return (
    <main className="screen">
      <BackHeader title="Sign in" onBack={onBack} />
      <p className="lede">
        Enter your email.
        <br />
        We'll send you a sign-in code.
      </p>
      <form className="form" onSubmit={submit}>
        <input
          className="input"
          type="email"
          placeholder="you@example.com"
          aria-label="Email"
          autoFocus
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="button button-primary" disabled={!valid || sending}>
          {sending ? 'Sending…' : 'Send code'}
        </button>
      </form>
    </main>
  );
}

interface CodeStepProps {
  email: string;
  /** When the last code was sent, in ms since the epoch. */
  sentAt: number;
  onBack: () => void;
  onResent: (sentAt: number) => void;
  onVerified: () => void;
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
    let verified: boolean;
    try {
      verified = await verifyCode(email, code);
    } catch {
      setVerifying(false);
      setError("Couldn't check the code. Try again.");
      return;
    }
    if (verified) {
      onVerified();
      return;
    }
    setVerifying(false);
    setError("That code didn't work. Try again.");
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
    } catch {
      setError("Couldn't send a new code. Try again.");
    } finally {
      setResending(false);
    }
  }

  return (
    <main className="screen">
      <BackHeader title="Sign in" onBack={onBack} />
      <div className="check-email">
        <Mail size={29} />
        <h2>Check your email</h2>
        <p>Enter the 6-digit code we sent to</p>
        <strong>{email}</strong>
      </div>
      <form className="form" onSubmit={submit}>
        <input
          ref={input}
          className="input input-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="000000"
          aria-label="6-digit code"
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
          {verifying ? 'Verifying…' : 'Verify'}
        </button>
      </form>
      <button type="button" className="text-button" onClick={resend} disabled={resendWait > 0 || resending}>
        {resending ? 'Sending…' : resendWait > 0 ? `Resend code in ${resendWait}s` : 'Resend code'}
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
