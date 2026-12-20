import { useEffect, useState } from 'react';
import { endSession, isCodeAlive, recordUpdatesConsent } from '@/lib/auth';
import {
  account as accountItem,
  enabled as enabledItem,
  googleSignInFailed,
  pendingSignIn as pendingItem,
  signInRequested,
  type Account,
  type PendingSignIn,
} from '@/lib/storage';
import { Home } from './Home';
import { loadSettings, Settings, type SettingsValues } from './Settings';
import { CodeStep, EmailStep, NO_CONSENT } from './SignIn';
import { extensionVersion } from './ui';

type View = 'home' | 'email' | 'code' | 'settings';

interface Loaded {
  account: Account | null;
  /** Whether Interline is on. */
  enabled: boolean;
  settings: SettingsValues;
}

export function App() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [view, setView] = useState<View>('home');
  /** The email typed in the sign-in form. */
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState<PendingSignIn | null>(null);
  /** Google sign-in didn't work: the sign-in form says so. */
  const [googleFailed, setGoogleFailed] = useState(false);

  useEffect(() => {
    void (async () => {
      const [account, enabled, settings, savedPending, requested, failed] = await Promise.all([
        accountItem.get(),
        enabledItem.get(),
        loadSettings(),
        pendingItem.get(),
        signInRequested.get(),
        googleSignInFailed.get(),
      ]);
      if (requested) void signInRequested.set(false);
      if (failed) void googleSignInFailed.set(false);
      if (!account) {
        if (failed) {
          setGoogleFailed(true);
          setView('email');
        } else if (savedPending && isCodeAlive(savedPending.sentAt)) {
          // Back from reading the email: carry on at the code.
          setPending(savedPending);
          setEmail(savedPending.email);
          setView('code');
        } else if (requested) {
          setView('email'); // opened by the button on a video
        }
      }
      setLoaded({ account, enabled, settings });
    })();
    // Google sign-in finishes in the background, perhaps while this page is
    // open in a window of its own.
    return accountItem.watch((account) => {
      setLoaded((current) => current && { ...current, account });
      if (account) setView((current) => (current === 'email' || current === 'code' ? 'home' : current));
    });
  }, []);

  if (!loaded) return null;

  async function setAccount(account: Account | null) {
    await accountItem.set(account);
    setLoaded((current) => current && { ...current, account });
  }

  function setEnabled(enabled: boolean) {
    setLoaded((current) => current && { ...current, enabled });
    void enabledItem.set(enabled); // open YouTube tabs follow it
  }

  async function savePending(next: PendingSignIn | null) {
    await pendingItem.set(next);
    setPending(next);
  }

  switch (view) {
    case 'email':
      return (
        <EmailStep
          initialEmail={email}
          // Back from the code: the boxes stay as they were ticked.
          initialConsent={pending ? { updates: pending.emailUpdates ?? false, codes: true } : NO_CONSENT}
          googleFailed={googleFailed}
          onBack={() => setView('home')}
          onCodeSent={async (sentTo, emailUpdates) => {
            setEmail(sentTo);
            await savePending({ email: sentTo, sentAt: Date.now(), emailUpdates });
            setView('code');
          }}
        />
      );
    case 'code':
      if (!pending) return null;
      return (
        <CodeStep
          email={pending.email}
          sentAt={pending.sentAt}
          onBack={() => setView('email')}
          onResent={(sentAt) => void savePending({ ...pending, sentAt })}
          onVerified={async (verifiedEmail) => {
            // Before the account is set, which takes the popup home.
            if (pending.emailUpdates) await recordUpdatesConsent();
            await setAccount({ email: verifiedEmail });
            await savePending(null);
            setView('home');
          }}
        />
      );
    case 'settings':
      return (
        <Settings
          initial={loaded.settings}
          onBack={async () => {
            // Pick up what was changed so reopening Settings starts from it.
            const settings = await loadSettings();
            setLoaded((current) => current && { ...current, settings });
            setView('home');
          }}
        />
      );
    default:
      return (
        <Home
          account={loaded.account}
          version={extensionVersion()}
          enabled={loaded.enabled}
          onEnabledChange={setEnabled}
          onSignIn={() => setView('email')}
          onSignOut={() => {
            void setAccount(null);
            void endSession();
          }}
          onOpenSettings={() => setView('settings')}
        />
      );
  }
}
