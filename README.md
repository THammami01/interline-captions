# Interline (prototype)

A Chrome extension that shows YouTube captions in several languages at once, inside YouTube's
caption box: YouTube's own auto-translations into the languages you pick, then the captions picked in
YouTube's CC menu, usually the video's original:

```
[EN] but not anymore. What makes AI agents so unique?
[DE] aber jetzt nicht mehr. Was macht KI Agenten so einzigartig?
```

## Try it

1. `npm install`
2. `npm run build`
3. In Chrome, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick
   `.output/chrome-mv3`.
4. Sign in, from the extension's popup or the **Sign in for multi-language captions** button on any
   video. Use any email; the code is always `000000` for now, and no email is sent.
5. Open a YouTube video and turn on captions (CC). Pick the languages in the extension's popup under
   **Settings → Output languages** (English by default).

While working on it, `npm run dev` keeps `.output/chrome-mv3-dev` up to date; load that folder instead.

## How it works

- `src/entrypoints/youtube-hook.content.ts` runs in YouTube's page before the player loads. When the
  player asks for a caption track (`/api/timedtext`, `fmt=json3`), the hook downloads that track as is
  and translated by YouTube (`tlang`) into each output language, merges them
  (`src/lib/captions/merge.ts`) and hands the result to the player, which renders it like any other
  track.
- `src/entrypoints/youtube-bridge.content.ts` passes the caption settings (whether Interline is on,
  output languages, whether to show YouTube's CC language, line prefix, text direction, word
  streaming, caption position, whether someone is signed in) from extension storage to the page, and
  the hook reloads the captions when they change.
- `src/entrypoints/youtube-sign-in.content.ts` puts the sign-in button on the video while nobody is
  signed in and Interline is on. Clicking it asks `src/entrypoints/background.ts` to open the popup at the sign-in form.
- `src/lib/auth.ts` is the sign-in by emailed code. There is no server yet, so nothing is sent and the
  code is always `000000`; the requests a server would answer are commented out.
- `src/entrypoints/popup/` is the React popup: sign-in, an on/off switch, and Settings for the output
  languages, YouTube's CC language, line prefix, text direction, word streaming and caption
  position. **Reset to defaults** puts them all back in one write. **Contact Support** starts an
  email to `contact@tarekhammami.com`.

What you see:

- **Signed out**, YouTube's captions show unchanged, and the video has a **Sign in for multi-language
  captions — it's free** button at its top right. It fades in and out with YouTube's controls.
- **Switched off**, with the switch on the popup's main screen, YouTube's captions show unchanged and
  the video gets no sign-in button. Open YouTube tabs follow straight away.
- **Settings → Output languages** gives each language a caption line, in the order listed: Language
  1, Language 2 (which can be left at **None**) and, with **Add language**, up to five. **Show
  YouTube's CC language**, on by default, adds a last line in the language YouTube's CC menu shows:
  the video's own, or the one picked under **Auto-translate**. It is left out when that language is
  already listed. A listed language that is the video's own shows the original captions in its place.
  Updating from a version with one output language keeps it as Language 1.
- **Uploaded captions** appear whole, all lines at once, with YouTube's timing.
- **Auto-generated captions** grow word by word with YouTube's word timings. YouTube does not time the
  words of its translations, so those lines grow at the same pace and all lines finish together. A
  finished caption stays up at least 0.8 s before the next one replaces it. With **Settings → Stream
  words** off, each caption appears whole when its first word is spoken.
- Each line starts with its language (`[DE]`), a dash or nothing, as picked under **Settings → Line
  prefix**.
- **Settings → Text direction** makes every line read left to right (**LTR**) or right to left
  (**RTL**, for Arabic, Hebrew, Persian or Urdu lines), with Unicode direction marks around each line.
  **Default** leaves it to YouTube, which shows every line right to left while the CC menu is set to
  a right-to-left language, and left to right otherwise. The direction is the same for every line,
  so a line in the other direction shows its tag and end punctuation on the other side.
  Auto-generated captions in the middle read right to left from a fixed right edge, a fifth of the
  way in, mirroring YouTube's left edge.
- **Settings → Caption position** moves the captions to a corner or to the middle of the top or
  bottom edge. Bottom centre, the default, leaves them where YouTube puts them. Text lines up with its
  side of the video, so on the right a streaming line grows leftward. Auto-generated captions in the
  middle keep the fixed left edge YouTube gives its own, about a fifth of the way in (nearer the edge
  when captions are enlarged), and grow rightward.
- The track picked in YouTube's CC menu is the original every line is made from; an auto-translation
  picked there only sets the language of the CC line. When the only line would be what the CC menu
  shows anyway, YouTube's own captions show unchanged. A translation YouTube doesn't deliver leaves
  its line out until the captions next load.
- Changing a setting reloads the captions in open YouTube tabs; YouTube briefly shows its
  track-name banner, as it does whenever captions load.

## Scripts

| Command           | Does                                       |
| ----------------- | ------------------------------------------ |
| `npm test`        | caption, settings and sign-in tests        |
| `npm run compile` | type-check                                 |
| `npm run build`   | production build in `.output/chrome-mv3`   |
| `npm run zip`     | zipped build for the Chrome Web Store      |
| `npm run icons`   | redraws the toolbar icons in `public/icon` |

## Renaming

The name, Interline, lives in `wxt.config.ts` (`manifest.name`), `APP_NAME` in
`src/entrypoints/popup/ui.tsx`, the popup's `index.html` and the main screen's switch (`Home.tsx`).
In lower case it also starts the names used inside YouTube's page: the settings attribute and event
(`src/lib/bridge.ts`), the hook's install flag and log prefix (`src/lib/captions/hook.ts`), the
sign-in button's element and font (`src/lib/sign-in-button.ts`) and the sign-in message
(`src/lib/messages.ts`). The icon is drawn by `scripts/generate-icons.mjs`. The support address is
`SUPPORT_EMAIL`, next to `APP_NAME`.

## Limits

- Other extensions that rewrite YouTube captions can get in the way; turn them off while testing.
- The extension relies on YouTube's internal caption format and `tlang` translation, which YouTube can
  change without notice.
- Sign-in is only checked inside the extension. The captions come straight from YouTube, so a modified
  copy of the extension could skip it.
- YouTube may centre the captions of its films and TV shows whatever the position setting says.
