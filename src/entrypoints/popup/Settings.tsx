import { ChevronDown, Mail, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { isSameLanguage, languageTag } from '@/lib/captions/language';
import { LANGUAGES } from '@/lib/languages';
import { MAX_OUTPUT_LANGUAGES, type BoxPosition, type PrefixStyle, type TextDirection } from '@/lib/settings';
import {
  captionPosition,
  outputLanguages,
  prefixStyle,
  resetItems,
  showCcLanguage,
  streamWords,
  textDirection,
} from '@/lib/storage';
import { BackHeader, ChoiceRow, PositionPicker, SectionLabel, SUPPORT_EMAIL, supportMailto, ToggleRow } from './ui';

/** Everything the Settings screen shows, as stored. */
export interface SettingsValues {
  languages: readonly string[];
  showCc: boolean;
  prefix: PrefixStyle;
  direction: TextDirection;
  stream: boolean;
  position: BoxPosition;
}

export async function loadSettings(): Promise<SettingsValues> {
  const [languages, showCc, prefix, direction, stream, position] = await Promise.all([
    outputLanguages.get(),
    showCcLanguage.get(),
    prefixStyle.get(),
    textDirection.get(),
    streamWords.get(),
    captionPosition.get(),
  ]);
  return { languages, showCc, prefix, direction, stream, position };
}

/** One row per language, '' for a row with none picked; Language 2 always has a row. */
function toRows(languages: readonly string[]): string[] {
  return languages.length > 1 ? [...languages] : [languages[0] ?? outputLanguages.fallback[0] ?? 'en', ''];
}

/** The languages the rows add up to, in order. */
function fromRows(rows: readonly string[]): string[] {
  return rows.filter(Boolean);
}

interface SettingsProps {
  initial: SettingsValues;
  onBack: () => void;
}

export function Settings({ initial, onBack }: SettingsProps) {
  const [rows, setRows] = useState(() => toRows(initial.languages));
  const [showCc, setShowCc] = useState(initial.showCc);
  const [prefix, setPrefix] = useState(initial.prefix);
  const [direction, setDirection] = useState(initial.direction);
  const [stream, setStream] = useState(initial.stream);
  const [position, setPosition] = useState(initial.position);

  // Open YouTube tabs pick these up immediately.
  function changeRows(next: string[]) {
    setRows(next);
    // An empty row stores nothing, so adding one doesn't reload the captions.
    if (fromRows(next).join() !== fromRows(rows).join()) void outputLanguages.set(fromRows(next));
  }

  function chooseLanguage(index: number, code: string) {
    changeRows(rows.map((row, i) => (i === index ? code : row)));
  }

  function removeLanguage(index: number) {
    // Language 2 keeps its row, emptied, when it's the last one.
    changeRows(rows.length > 2 ? rows.filter((_, i) => i !== index) : rows.map((row, i) => (i === index ? '' : row)));
  }

  function chooseShowCc(on: boolean) {
    setShowCc(on);
    void showCcLanguage.set(on);
  }

  function choosePrefix(style: PrefixStyle) {
    setPrefix(style);
    void prefixStyle.set(style);
  }

  function chooseDirection(value: TextDirection) {
    setDirection(value);
    void textDirection.set(value);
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
    setRows(toRows(outputLanguages.fallback));
    setShowCc(showCcLanguage.fallback);
    setPrefix(prefixStyle.fallback);
    setDirection(textDirection.fallback);
    setStream(streamWords.fallback);
    setPosition(captionPosition.fallback);
    void resetItems([outputLanguages, showCcLanguage, prefixStyle, textDirection, streamWords, captionPosition]);
  }

  const firstTag = languageTag(rows[0] ?? '');
  const emptyRow = rows.indexOf('');
  // Language 1 stays; an empty Language 2 with nothing after it has nothing to remove.
  const removable = rows.map((code, index) => index > 0 && (code !== '' || rows.length > 2));

  return (
    <main className="screen settings">
      <BackHeader title="Settings" onBack={onBack} />

      <section className="section section-tight">
        <SectionLabel>Output languages</SectionLabel>
        <ol className="languages">
          {rows.map((code, index) => (
            <li key={index} className="language-row">
              <span className="language-number" aria-hidden="true">
                {index + 1}
              </span>
              <label className="select">
                <select
                  value={code}
                  aria-label={`Language ${index + 1}`}
                  onChange={(event) => chooseLanguage(index, event.target.value)}
                >
                  {index > 0 && <option value="">None</option>}
                  {LANGUAGES.map((language) => (
                    <option
                      key={language.code}
                      value={language.code}
                      // Each language gets one line: those picked in other rows can't be picked again.
                      disabled={rows.some((row, i) => i !== index && row !== '' && isSameLanguage(row, language.code))}
                    >
                      {language.name}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} />
              </label>
              {removable[index] ? (
                <button
                  type="button"
                  className="icon-button remove-language"
                  aria-label={`Remove language ${index + 1}`}
                  title="Remove"
                  onClick={() => removeLanguage(index)}
                >
                  <X size={14} />
                </button>
              ) : (
                // Keeps the selects lined up while another row has a remove button.
                removable.some(Boolean) && <span className="remove-language" aria-hidden="true" />
              )}
            </li>
          ))}
        </ol>
        {rows.length < MAX_OUTPUT_LANGUAGES && (
          <button
            type="button"
            className="add-language"
            disabled={emptyRow !== -1}
            title={emptyRow !== -1 ? `Pick Language ${emptyRow + 1} first` : undefined}
            onClick={() => changeRows([...rows, ''])}
          >
            <Plus size={14} />
            Add language
          </button>
        )}
        <div>
          <ToggleRow
            label="Show YouTube's CC language"
            info="Also shows the captions picked in YouTube's CC menu (the video's own language or an auto-translation) as the last line, unless that language is selected above."
            checked={showCc}
            onChange={chooseShowCc}
          />
          <ChoiceRow
            label="Line prefix"
            choices={[
              { value: 'tag', label: `[${firstTag}]`, description: `Language code, like [${firstTag}]` },
              { value: 'dash', label: '-', description: 'Dash' },
              { value: 'none', label: 'None', description: 'No prefix' },
            ]}
            value={prefix}
            onChange={choosePrefix}
          />
          <ChoiceRow
            label="Text direction"
            info="LTR or RTL makes every line read that way. Default leaves it to YouTube, which shows every line right to left while the CC menu is set to a right-to-left language, such as Arabic or Hebrew."
            choices={[
              { value: 'default', label: 'Default', description: 'As YouTube shows it' },
              { value: 'ltr', label: 'LTR', description: 'Left to right' },
              { value: 'rtl', label: 'RTL', description: 'Right to left' },
            ]}
            value={direction}
            onChange={chooseDirection}
          />
          <ToggleRow
            label="Stream words"
            info="Captions appear word by word as they're spoken. Off: each line appears whole. Has no effect either way when YouTube doesn't stream the video's captions word by word."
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
