import { ArrowLeft } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { browser } from 'wxt/browser';
import type { BoxPosition } from '@/lib/settings';
import { BOX_POSITIONS } from '@/lib/settings';
import { t, type MessageKey } from '@/lib/i18n';
import { version } from '@@/package.json';

export const APP_NAME = 'interline';
/** Where "Contact Support" writes to. */
export const SUPPORT_EMAIL = 'interline@updates.adfynd.com';

export function extensionVersion(): string {
  try {
    return browser.runtime.getManifest().version;
  } catch {
    return version; // popup opened outside the extension, as a design preview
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
      <button type="button" className="icon-button back-button" aria-label={t('back')} onClick={onBack}>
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
  /** What the setting does, in small type under it. */
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** What a setting does, under its row. Its control names it for screen readers by `id`. */
function SettingDescription({ id, children }: { id: string; children?: string }) {
  return children ? (
    <p id={id} className="setting-description">
      {children}
    </p>
  ) : null;
}

export function ToggleRow({ label, description, checked, onChange }: ToggleRowProps) {
  const descriptionId = useId();
  return (
    <div className="setting">
      <div className="toggle-row">
        <span>{label}</span>
        <Toggle
          label={label}
          describedBy={description ? descriptionId : undefined}
          checked={checked}
          onChange={onChange}
        />
      </div>
      <SettingDescription id={descriptionId}>{description}</SettingDescription>
    </div>
  );
}

interface ToggleProps {
  /** What it switches on and off, for screen readers. */
  label: string;
  /** The id of text that says more about it, for screen readers. */
  describedBy?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function Toggle({ label, describedBy, checked, onChange }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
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
  /** What the setting does, in small type under it. */
  description?: string;
  choices: Choice<T>[];
  value: T;
  onChange: (value: T) => void;
}

/** A setting with a few options side by side; the chosen one is blue, like a toggle that's on. */
export function ChoiceRow<T extends string>({ label, description, choices, value, onChange }: ChoiceRowProps<T>) {
  const descriptionId = useId();
  return (
    <div className="setting">
      <div className="toggle-row">
        <span>{label}</span>
        <div
          className="choices"
          role="radiogroup"
          aria-label={label}
          aria-describedby={description ? descriptionId : undefined}
        >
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
      <SettingDescription id={descriptionId}>{description}</SettingDescription>
    </div>
  );
}

interface PositionPickerProps {
  label: string;
  value: BoxPosition;
  onChange: (position: BoxPosition) => void;
}

/** The six spots, on a small frame standing for the video. */
const POSITION_NAMES: Record<BoxPosition, MessageKey> = {
  'top-left': 'positionTopLeft',
  'top-center': 'positionTopCenter',
  'top-right': 'positionTopRight',
  'bottom-left': 'positionBottomLeft',
  'bottom-center': 'positionBottomCenter',
  'bottom-right': 'positionBottomRight',
};

export function PositionPicker({ label, value, onChange }: PositionPickerProps) {
  return (
    <div className="positions" role="radiogroup" aria-label={label}>
      {BOX_POSITIONS.map((position) => (
        <button
          key={position}
          type="button"
          role="radio"
          aria-checked={position === value}
          aria-label={t(POSITION_NAMES[position])}
          className="position"
          data-position={position}
          onClick={() => onChange(position)}
        />
      ))}
    </div>
  );
}
