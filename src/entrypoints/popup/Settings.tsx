import { ChevronDown, Mail } from 'lucide-react';
import { useState } from 'react';
import { languageTag } from '@/lib/captions/language';
import { LANGUAGES } from '@/lib/languages';
import {
  BOX_BACKGROUNDS,
  DEFAULT_BOX_POSITION,
  DEFAULT_SETTINGS,
  TEXT_COLORS,
  type BoxPosition,
  type CaptionBox,
  type MockSettings,
  type PrefixStyle,
  type TextStyle,
} from '@/lib/settings';
import { captionPosition, mockSettings, outputLanguage, prefixStyle, streamWords } from '@/lib/storage';
import {
  BackHeader,
  ChoiceRow,
  Group,
  PositionPicker,
  SectionLabel,
  Slider,
  SUPPORT_EMAIL,
  supportMailto,
  Swatches,
  ToggleRow,
} from './ui';

/** Everything the Settings screen shows, as stored. */
export interface SettingsValues {
  language: string;
  prefix: PrefixStyle;
  stream: boolean;
  position: BoxPosition;
  settings: MockSettings;
}

export async function loadSettings(): Promise<SettingsValues> {
  const [language, prefix, stream, position, settings] = await Promise.all([
    outputLanguage.get(),
    prefixStyle.get(),
    streamWords.get(),
    captionPosition.get(),
    mockSettings.get(),
  ]);
  return { language, prefix, stream, position, settings };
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
  const [settings, setSettings] = useState(initial.settings);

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

  function resetAppearance() {
    update({
      ...settings,
      original: DEFAULT_SETTINGS.original,
      translated: DEFAULT_SETTINGS.translated,
      box: DEFAULT_SETTINGS.box,
    });
    choosePosition(DEFAULT_BOX_POSITION);
  }

  function update(next: MockSettings) {
    setSettings(next);
    void mockSettings.set(next);
  }
  const updateText = (key: 'original' | 'translated', patch: Partial<TextStyle>) =>
    update({ ...settings, [key]: { ...settings[key], ...patch } });
  const updateBox = (patch: Partial<CaptionBox>) => update({ ...settings, box: { ...settings.box, ...patch } });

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
          <ToggleRow
            label="Show captions"
            checked={settings.showCaptions}
            onChange={(showCaptions) => update({ ...settings, showCaptions })}
          />
          <ToggleRow
            label="Show original captions"
            checked={settings.showOriginal}
            onChange={(showOriginal) => update({ ...settings, showOriginal })}
          />
          <ToggleRow
            label="Translation notes"
            info="Short notes on idioms and references that don't translate directly."
            checked={settings.translationNotes}
            onChange={(translationNotes) => update({ ...settings, translationNotes })}
          />
        </div>
      </section>

      <hr className="divider" />

      <section className="section">
        <SectionLabel>Caption appearance</SectionLabel>
        {(['original', 'translated'] as const).map((key) => (
          <Group key={key} title={key === 'original' ? 'Original captions' : 'Translated captions'}>
            <Slider
              label="Size"
              value={settings[key].size}
              min={0.5}
              max={2}
              step={0.1}
              format={(value) => `${value.toFixed(1)}x`}
              onChange={(size) => updateText(key, { size })}
            />
            <Slider
              label="Weight"
              value={settings[key].weight}
              min={300}
              max={700}
              step={100}
              format={String}
              onChange={(weight) => updateText(key, { weight })}
            />
            <Swatches
              label="Color"
              colors={TEXT_COLORS}
              value={settings[key].color}
              onChange={(color) => updateText(key, { color })}
            />
          </Group>
        ))}
        <Group title="Caption box">
          <PositionPicker value={position} onChange={choosePosition} />
          <Swatches
            label="Background"
            colors={BOX_BACKGROUNDS}
            value={settings.box.background}
            onChange={(background) => updateBox({ background })}
          />
          <Slider
            label="Border radius"
            value={settings.box.borderRadius}
            min={0}
            max={20}
            step={1}
            format={(value) => `${value}px`}
            onChange={(borderRadius) => updateBox({ borderRadius })}
          />
          <Slider
            label="Padding"
            value={settings.box.padding}
            min={4}
            max={24}
            step={1}
            format={(value) => `${value}px`}
            onChange={(padding) => updateBox({ padding })}
          />
          <Slider
            label="Horizontal margin"
            value={settings.box.horizontalMargin}
            min={0}
            max={25}
            step={1}
            format={(value) => `${value}%`}
            onChange={(horizontalMargin) => updateBox({ horizontalMargin })}
          />
        </Group>
        <Group>
          <button type="button" className="button button-outline button-quiet" onClick={resetAppearance}>
            Reset to defaults
          </button>
        </Group>
      </section>

      <hr className="divider" />

      {/* A new tab, so a webmail handler (e.g. Gmail) opens there rather than inside the popup. */}
      <a className="contact" href={supportMailto()} target="_blank" rel="noreferrer" title={SUPPORT_EMAIL}>
        <Mail size={14} />
        Contact Support
      </a>
    </main>
  );
}
