import { Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { BackHeader } from './ui';

// Mocked sign-in: nothing is sent anywhere. Any valid-looking email and any
// six digits are accepted, after a short pause so the buttons' busy states show.
const MOCK_DELAY_MS = 600;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const pause = () => new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));

interface EmailStepProps {
  initialEmail: string;
  onBack: () => void;
  onCodeSent: (email: string) => void;
}

export function EmailStep({ initialEmail, onBack, onCodeSent }: EmailStepProps) {
  const [email, setEmail] = useState(initialEmail);
  const [sending, setSending] = useState(false);
  const valid = EMAIL_PATTERN.test(email.trim());

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || sending) return;
    setSending(true);
    await pause();
    onCodeSent(email.trim());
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
        <button type="submit" className="button button-primary" disabled={!valid || sending}>
          {sending ? 'Sending…' : 'Send code'}
        </button>
      </form>
    </main>
  );
}

interface CodeStepProps {
  email: string;
  onBack: () => void;
  onVerified: () => void;
}

export function CodeStep({ email, onBack, onVerified }: CodeStepProps) {
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resent, setResent] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (code.length !== 6 || verifying) return;
    setVerifying(true);
    await pause();
    onVerified();
  }

  function resend() {
    setResent(true);
    setTimeout(() => setResent(false), 2000);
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
          className="input input-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="000000"
          aria-label="6-digit code"
          maxLength={6}
          autoFocus
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
        />
        <button type="submit" className="button button-primary" disabled={code.length !== 6 || verifying}>
          {verifying ? 'Verifying…' : 'Verify'}
        </button>
      </form>
      <button type="button" className="text-button" onClick={resend} disabled={resent}>
        {resent ? 'Code sent' : 'Resend code'}
      </button>
    </main>
  );
}
