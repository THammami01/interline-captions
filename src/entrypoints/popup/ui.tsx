import { ArrowLeft, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { browser } from 'wxt/browser';
import type { BoxPosition } from '@/lib/settings';
import { BOX_POSITIONS } from '@/lib/settings';

export const APP_NAME = 'interline';
/** Where "Contact Support" writes to. */
export const SUPPORT_EMAIL = 'contact@tarekhammami.com';

export function extensionVersion(): string {
  try {
    return browser.runtime.getManifest().version;
  } catch {
    return '0.0.1'; // popup opened outside the extension, as a design preview
  }
}

/** A new email to support. The version in the subject tells which build a report is about. */
export function supportMailto(): string {
  const name = APP_NAME.charAt(0).toUpperCase() + APP_NAME.slice(1);
  const subject = `${name} support (v${extensionVersion()})`;
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`;
}

export function Header({ version }: { version: string }) {
  return (
    <header className="header">
      <span className="logo">
        <span className="logo-mark">{APP_NAME[0]}</span>
        {APP_NAME.slice(1)}
      </span>
      <span className="badge">v{version}</span>
    </header>
  );
}

export function BackHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <header className="back-header">
      <button type="button" className="icon-button back-button" aria-label="Back" onClick={onBack}>
        <ArrowLeft size={16} />
      </button>
      <h1>{title}</h1>
    </header>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <h2 className="section-label">{children}</h2>;
}

interface ToggleRowProps {
  label: string;
  info?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** A setting's name, with an (i) that shows `info` when there is some. */
function RowLabel({ label, info }: { label: string; info?: string }) {
  return (
    <span className="toggle-label">
      {label}
      {info && (
        <span className="info" title={info} aria-label={info}>
          <Info size={15} fill="currentColor" stroke="#fff" strokeWidth={2.5} />
        </span>
      )}
    </span>
  );
}

export function ToggleRow({ label, info, checked, onChange }: ToggleRowProps) {
  return (
    <div className="toggle-row">
      <RowLabel label={label} info={info} />
      <Toggle label={label} checked={checked} onChange={onChange} />
    </div>
  );
}

interface ToggleProps {
  /** What it switches on and off, for screen readers. */
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function Toggle({ label, checked, onChange }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="toggle"
      onClick={() => onChange(!checked)}
    />
  );
}

export interface Choice<T extends string> {
  value: T;
  /** What the button shows. */
  label: string;
  /** What it means, for the tooltip and screen readers. */
  description: string;
}

interface ChoiceRowProps<T extends string> {
  label: string;
  info?: string;
  choices: Choice<T>[];
  value: T;
  onChange: (value: T) => void;
}

/** A setting with a few options side by side; the chosen one is blue, like a toggle that's on. */
export function ChoiceRow<T extends string>({ label, info, choices, value, onChange }: ChoiceRowProps<T>) {
  return (
    <div className="toggle-row">
      <RowLabel label={label} info={info} />
      <div className="choices" role="radiogroup" aria-label={label}>
        {choices.map((choice) => (
          <button
            key={choice.value}
            type="button"
            role="radio"
            aria-checked={choice.value === value}
            aria-label={choice.description}
            title={choice.description}
            className="choice"
            onClick={() => onChange(choice.value)}
          >
            {choice.label}
          </button>
        ))}
      </div>
    </div>
  );
}

interface PositionPickerProps {
  label: string;
  value: BoxPosition;
  onChange: (position: BoxPosition) => void;
}

/** The six spots, on a small frame standing for the video. */
export function PositionPicker({ label, value, onChange }: PositionPickerProps) {
  return (
    <div className="positions" role="radiogroup" aria-label={label}>
      {BOX_POSITIONS.map((position) => (
        <button
          key={position}
          type="button"
          role="radio"
          aria-checked={position === value}
          aria-label={position.replace('-', ' ')}
          className="position"
          data-position={position}
          onClick={() => onChange(position)}
        />
      ))}
    </div>
  );
}
