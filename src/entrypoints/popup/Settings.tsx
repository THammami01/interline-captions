import { ChevronDown, Mail, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { isSameLanguage, languageTag } from '@/lib/captions/language';
import { t, uiLanguage } from '@/lib/i18n';
import { LANGUAGES, localizeLanguages } from '@/lib/languages';
import { MAX_OUTPUT_LANGUAGES, type BoxPosition, type PrefixStyle, type StreamStyle, type TextDirection } from '@/lib/settings';
import {
  captionPosition,
  outputLanguages,
  prefixStyle,
  resetItems,
  showCcLanguage,
  streamStyle,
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
  streamStyle: StreamStyle;
  position: BoxPosition;
}

export async function loadSettings(): Promise<SettingsValues> {
  const [languages, showCc, prefix, direction, stream, style, position] = await Promise.all([
    outputLanguages.get(),
    showCcLanguage.get(),
    prefixStyle.get(),
    textDirection.get(),
    streamWords.get(),
    streamStyle.get(),
    captionPosition.get(),
  ]);
  return { languages, showCc, prefix, direction, stream, streamStyle: style, position };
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
  const [style, setStyle] = useState(initial.streamStyle);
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

  // One row for both settings: Off turns streaming off and keeps the style for next time.
  function chooseStreaming(value: StreamStyle | 'off') {
    const on = value !== 'off';
    setStream(on);
    void streamWords.set(on);
    if (on) {
      setStyle(value);
      void streamStyle.set(value);
    }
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
    setStyle(streamStyle.fallback);
    setPosition(captionPosition.fallback);
    void resetItems([outputLanguages, showCcLanguage, prefixStyle, textDirection, streamWords, streamStyle, captionPosition]);
  }

  const languageList = useMemo(() => localizeLanguages(LANGUAGES, uiLanguage()), []);
  const firstTag = languageTag(rows[0] ?? '');
  const emptyRow = rows.indexOf('');
  // Language 1 stays; an empty Language 2 with nothing after it has nothing to remove.
  const removable = rows.map((code, index) => index > 0 && (code !== '' || rows.length > 2));

  return (
    <main className="screen settings">
      <BackHeader title={t('settings')} onBack={onBack} />

      <section className="section section-tight">
        <SectionLabel>{t('outputLanguages')}</SectionLabel>
        <ol className="languages">
          {rows.map((code, index) => (
            <li key={index} className="language-row">
              <span className="language-number" aria-hidden="true">
                {index + 1}
              </span>
              <label className="select">
                <select
                  value={code}
                  aria-label={t('languageNumber', { n: index + 1 })}
                  onChange={(event) => chooseLanguage(index, event.target.value)}
                >
                  {index > 0 && <option value="">{t('none')}</option>}
                  {languageList.map((language) => (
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
                  aria-label={t('removeLanguage', { n: index + 1 })}
                  title={t('remove')}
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
            title={emptyRow !== -1 ? t('pickLanguageFirst', { n: emptyRow + 1 }) : undefined}
            onClick={() => changeRows([...rows, ''])}
          >
            <Plus size={14} />
            {t('addLanguage')}
          </button>
        )}
        <div className="settings-list">
          <ToggleRow
            label={t('showCcLanguage')}
            description={t('showCcLanguageNote')}
            checked={showCc}
            onChange={chooseShowCc}
          />
          <ChoiceRow
            label={t('linePrefix')}
            choices={[
              { value: 'tag', label: `[${firstTag}]`, description: t('prefixTagNote', { tag: firstTag }) },
              { value: 'dash', label: '-', description: t('prefixDashNote') },
              { value: 'none', label: t('none'), description: t('prefixNoneNote') },
            ]}
            value={prefix}
            onChange={choosePrefix}
          />
          <ChoiceRow
            label={t('textDirection')}
            description={t('textDirectionNote')}
            choices={[
              { value: 'default', label: t('directionDefault'), description: t('directionDefaultNote') },
              { value: 'ltr', label: 'LTR', description: t('directionLtrNote') },
              { value: 'rtl', label: 'RTL', description: t('directionRtlNote') },
            ]}
            value={direction}
            onChange={chooseDirection}
          />
          <ChoiceRow<StreamStyle | 'off'>
            label={t('streamWords')}
            description={t('streamWordsNote')}
            choices={[
              { value: 'off', label: t('streamOff'), description: t('streamOffNote') },
              { value: 'appear', label: t('streamAppear'), description: t('streamAppearNote') },
              { value: 'fill', label: t('streamFill'), description: t('streamFillNote') },
              { value: 'word', label: t('streamWord'), description: t('streamWordNote') },
            ]}
            value={stream ? style : 'off'}
            onChange={chooseStreaming}
          />
        </div>
      </section>

      <hr className="divider" />

      <section className="section section-tight">
        <SectionLabel>{t('captionPosition')}</SectionLabel>
        <PositionPicker label={t('captionPosition')} value={position} onChange={choosePosition} />
      </section>

      <hr className="divider" />

      <button type="button" className="button button-outline button-quiet" onClick={resetAll}>
        {t('resetToDefaults')}
      </button>
      {/* A new tab, so a webmail handler (e.g. Gmail) opens there rather than inside the popup. */}
      <a className="contact" href={supportMailto()} target="_blank" rel="noreferrer" title={SUPPORT_EMAIL}>
        <Mail size={14} />
        {t('contactSupport')}
      </a>
    </main>
  );
}
