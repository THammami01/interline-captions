import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import type { MockSettings } from '@/lib/settings';
import { account as accountItem, mockSettings, outputLanguage, type Account } from '@/lib/storage';
import { Home } from './Home';
import { Settings } from './Settings';
import { CodeStep, EmailStep } from './SignIn';

type View = 'home' | 'email' | 'code' | 'settings';

interface Loaded {
  account: Account | null;
  language: string;
  settings: MockSettings;
}

function extensionVersion(): string {
  try {
    return browser.runtime.getManifest().version;
  } catch {
    return '0.0.1'; // popup opened outside the extension, as a design preview
  }
}

export function App() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [view, setView] = useState<View>('home');
  const [email, setEmail] = useState('');

  useEffect(() => {
    void Promise.all([accountItem.get(), outputLanguage.get(), mockSettings.get()]).then(([account, language, settings]) =>
      setLoaded({ account, language, settings }),
    );
  }, []);

  if (!loaded) return null;

  async function setAccount(account: Account | null) {
    await accountItem.set(account);
    setLoaded((current) => current && { ...current, account });
  }

  switch (view) {
    case 'email':
      return (
        <EmailStep
          initialEmail={email}
          onBack={() => setView('home')}
          onCodeSent={(sentTo) => {
            setEmail(sentTo);
            setView('code');
          }}
        />
      );
    case 'code':
      return (
        <CodeStep
          email={email}
          onBack={() => setView('email')}
          onVerified={async () => {
            await setAccount({ email });
            setView('home');
          }}
        />
      );
    case 'settings':
      return (
        <Settings
          initialLanguage={loaded.language}
          initialSettings={loaded.settings}
          onBack={async () => {
            // Pick up what was changed so reopening Settings starts from it.
            const [language, settings] = await Promise.all([outputLanguage.get(), mockSettings.get()]);
            setLoaded((current) => current && { ...current, language, settings });
            setView('home');
          }}
        />
      );
    default:
      return (
        <Home
          account={loaded.account}
          version={extensionVersion()}
          onSignIn={() => setView('email')}
          onSignOut={() => void setAccount(null)}
          onOpenSettings={() => setView('settings')}
        />
      );
  }
}
