import { LogOut, Settings as SettingsIcon } from 'lucide-react';
import type { Account } from '@/lib/storage';
import { Header, Toggle } from './ui';

interface HomeProps {
  account: Account | null;
  version: string;
  /** Whether Dualine is on. */
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenSettings: () => void;
}

export function Home({ account, version, enabled, onEnabledChange, onSignIn, onSignOut, onOpenSettings }: HomeProps) {
  return (
    <main className="screen">
      <Header version={version} />
      {account ? (
        <>
          <div className="account">
            <span className="account-email" title={account.email}>
              {account.email}
            </span>
            <span className="badge">Free</span>
            <button type="button" className="icon-button" aria-label="Sign out" title="Sign out" onClick={onSignOut}>
              <LogOut size={14} />
            </button>
          </div>
          <section className="card">
            <div className="card-head">
              <h2 className="card-title">{enabled ? 'Dual captions are on' : 'Dual captions are off'}</h2>
              <Toggle label="Dual captions" checked={enabled} onChange={onEnabledChange} />
            </div>
            <p>
              {enabled
                ? 'Turn on captions (CC) in any YouTube video to see them in two languages.'
                : 'YouTube shows its own captions until you turn this back on.'}
            </p>
          </section>
        </>
      ) : (
        <>
          <div className="intro">
            <PlayIcon />
            <p>
              Dual-language captions
              <br />
              for any YouTube video.
            </p>
          </div>
          <button type="button" className="button button-primary" onClick={onSignIn}>
            Sign in to get started
          </button>
        </>
      )}
      <hr className="divider" />
      <button type="button" className="button button-outline" onClick={onOpenSettings}>
        <SettingsIcon size={16} />
        Settings
      </button>
    </main>
  );
}

/** A video frame with a play button. */
function PlayIcon() {
  return (
    <svg width="32" height="26" viewBox="0 0 32 26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="2" width="28" height="22" rx="5.5" />
      <path d="M12.5 8.75v9.5l8-4.75z" />
    </svg>
  );
}
