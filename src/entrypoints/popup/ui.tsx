import { ArrowLeft, Info } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { browser } from 'wxt/browser';
import type { BoxPosition } from '@/lib/settings';
import { BOX_POSITIONS } from '@/lib/settings';

export const APP_NAME = 'dualine';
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

export function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="group">
      {title && <h3 className="group-title">{title}</h3>}
      {children}
    </div>
  );
}

interface ToggleRowProps {
  label: string;
  info?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function ToggleRow({ label, info, checked, onChange }: ToggleRowProps) {
  return (
    <div className="toggle-row">
      <span className="toggle-label">
        {label}
        {info && (
          <span className="info" title={info} aria-label={info}>
            <Info size={15} fill="currentColor" stroke="#fff" strokeWidth={2.5} />
          </span>
        )}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className="toggle"
        onClick={() => onChange(!checked)}
      />
    </div>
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
  choices: Choice<T>[];
  value: T;
  onChange: (value: T) => void;
}

/** A setting with a few options side by side; the chosen one is blue, like a toggle that's on. */
export function ChoiceRow<T extends string>({ label, choices, value, onChange }: ChoiceRowProps<T>) {
  return (
    <div className="toggle-row">
      <span className="toggle-label">{label}</span>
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

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}

export function Slider({ label, value, min, max, step, format, onChange }: SliderProps) {
  const fraction = (value - min) / (max - min);
  // The blue part of the track ends under the middle of the 12px thumb.
  const style = { '--fill': `calc(6px + (100% - 12px) * ${fraction})` } as CSSProperties;
  return (
    <label className="field">
      <span className="field-head">
        <span>{label}</span>
        <span>{format(value)}</span>
      </span>
      <input
        type="range"
        className="slider"
        style={style}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

interface SwatchesProps {
  label: string;
  colors: string[];
  value: string;
  onChange: (color: string) => void;
}

export function Swatches({ label, colors, value, onChange }: SwatchesProps) {
  return (
    <div className="field field-block">
      <span className="field-head">{label}</span>
      <div className="swatches" role="radiogroup" aria-label={label}>
        {colors.map((color) => (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={color === value}
            aria-label={color}
            className="swatch"
            style={{ background: color }}
            onClick={() => onChange(color)}
          />
        ))}
      </div>
    </div>
  );
}

export function PositionPicker({ value, onChange }: { value: BoxPosition; onChange: (position: BoxPosition) => void }) {
  return (
    <div className="field field-block">
      <span className="field-head">Position</span>
      <div className="positions" role="radiogroup" aria-label="Position">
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
    </div>
  );
}
