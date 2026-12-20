import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import type { MockSettings, PrefixStyle } from '@/lib/settings';
import { account as accountItem, mockSettings, outputLanguage, prefixStyle, type Account } from '@/lib/storage';
import { Home } from './Home';
import { Settings } from './Settings';
import { CodeStep, EmailStep } from './SignIn';

type View = 'home' | 'email' | 'code' | 'settings';

interface Loaded {
  account: Account | null;
  language: string;
  prefix: PrefixStyle;
  settings: MockSettings;
}

/** Everything the Settings screen starts from. */
async function loadSettings(): Promise<Omit<Loaded, 'account'>> {
  const [language, prefix, settings] = await Promise.all([outputLanguage.get(), prefixStyle.get(), mockSettings.get()]);
  return { language, prefix, settings };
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
    void Promise.all([accountItem.get(), loadSettings()]).then(([account, settings]) => setLoaded({ account, ...settings }));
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
          initialPrefix={loaded.prefix}
          initialSettings={loaded.settings}
          onBack={async () => {
            // Pick up what was changed so reopening Settings starts from it.
            const settings = await loadSettings();
            setLoaded((current) => current && { ...current, ...settings });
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
