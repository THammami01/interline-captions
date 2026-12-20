import { ChevronDown, Mail } from 'lucide-react';
import { useState } from 'react';
import { languageTag } from '@/lib/captions/language';
import { LANGUAGES } from '@/lib/languages';
import type { BoxPosition, PrefixStyle } from '@/lib/settings';
import { captionPosition, outputLanguage, prefixStyle, resetItems, streamWords } from '@/lib/storage';
import { BackHeader, ChoiceRow, PositionPicker, SectionLabel, SUPPORT_EMAIL, supportMailto, ToggleRow } from './ui';

/** Everything the Settings screen shows, as stored. */
export interface SettingsValues {
  language: string;
  prefix: PrefixStyle;
  stream: boolean;
  position: BoxPosition;
}

export async function loadSettings(): Promise<SettingsValues> {
  const [language, prefix, stream, position] = await Promise.all([
    outputLanguage.get(),
    prefixStyle.get(),
    streamWords.get(),
    captionPosition.get(),
  ]);
  return { language, prefix, stream, position };
}

interface SettingsProps {
  initial: SettingsValues;
  onBack: () => void;
}

export function Settings({ initial, onBack }: SettingsProps) {
  const [language, setLanguage] = useState(initial.language);
  const [prefix, setPrefix] = useState(initial.prefix);
  const [stream, setStream] = useState(initial.stream);
  const [position, setPosition] = useState(initial.position);

  // Open YouTube tabs pick these up immediately.
  function chooseLanguage(code: string) {
    setLanguage(code);
    void outputLanguage.set(code);
  }

  function choosePrefix(style: PrefixStyle) {
    setPrefix(style);
    void prefixStyle.set(style);
  }

  function chooseStream(on: boolean) {
    setStream(on);
    void streamWords.set(on);
  }

  function choosePosition(spot: BoxPosition) {
    setPosition(spot);
    void captionPosition.set(spot);
  }

  function resetAll() {
    setLanguage(outputLanguage.fallback);
    setPrefix(prefixStyle.fallback);
    setStream(streamWords.fallback);
    setPosition(captionPosition.fallback);
    void resetItems([outputLanguage, prefixStyle, streamWords, captionPosition]);
  }

  return (
    <main className="screen settings">
      <BackHeader title="Settings" onBack={onBack} />

      <section className="section section-tight">
        <SectionLabel>Output language</SectionLabel>
        <label className="select">
          <select value={language} aria-label="Output language" onChange={(event) => chooseLanguage(event.target.value)}>
            {LANGUAGES.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
          <ChevronDown size={14} />
        </label>
        <div>
          <ChoiceRow
            label="Line prefix"
            choices={[
              { value: 'tag', label: `[${languageTag(language)}]`, description: `Language code, like [${languageTag(language)}]` },
              { value: 'dash', label: '-', description: 'Dash' },
              { value: 'none', label: 'None', description: 'No prefix' },
            ]}
            value={prefix}
            onChange={choosePrefix}
          />
          <ToggleRow
            label="Stream words"
            info="Auto-generated captions appear word by word as they're spoken. Off: each line appears whole."
            checked={stream}
            onChange={chooseStream}
          />
        </div>
      </section>

      <hr className="divider" />

      <section className="section section-tight">
        <SectionLabel>Caption position</SectionLabel>
        <PositionPicker label="Caption position" value={position} onChange={choosePosition} />
      </section>

      <hr className="divider" />

      <button type="button" className="button button-outline button-quiet" onClick={resetAll}>
        Reset to defaults
      </button>
      {/* A new tab, so a webmail handler (e.g. Gmail) opens there rather than inside the popup. */}
      <a className="contact" href={supportMailto()} target="_blank" rel="noreferrer" title={SUPPORT_EMAIL}>
        <Mail size={14} />
        Contact Support
      </a>
    </main>
  );
}
