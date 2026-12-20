# Dualine (prototype)

A Chrome extension that shows YouTube captions in two languages at once, the original and
YouTube's own auto-translation, inside YouTube's caption box:

```
[DE] aber jetzt nicht mehr. Was macht KI Agenten so einzigartig?
[EN] but not anymore. What makes AI agents so unique?
```

## Try it

1. `npm install`
2. `npm run build`
3. In Chrome, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick
   `.output/chrome-mv3`.
4. Open a YouTube video and turn on captions (CC). Pick the second language in the extension's popup
   under **Settings → Output language** (English by default).

While working on it, `npm run dev` keeps `.output/chrome-mv3-dev` up to date; load that folder instead.

## How it works

- `src/entrypoints/youtube-hook.content.ts` runs in YouTube's page before the player loads. When the
  player asks for a caption track (`/api/timedtext`, `fmt=json3`), the hook downloads that track twice,
  as is and translated by YouTube (`tlang`), merges the two (`src/lib/captions/merge.ts`) and hands the
  result to the player, which renders it like any other track.
- `src/entrypoints/youtube-bridge.content.ts` passes the caption settings (output language, line
  prefix, word streaming) from extension storage to the page, and the hook reloads the captions when
  they change.
- `src/entrypoints/popup/` is the React popup. Sign-in and every setting except **Output language**,
  **Line prefix** and **Stream words** are mock-ups: nothing is sent anywhere.

What you see:

- **Uploaded captions** appear as whole pairs, with YouTube's timing.
- **Auto-generated captions** grow word by word with YouTube's word timings. YouTube does not time the
  words of its translation, so that line grows at the same pace and both lines finish together. A
  finished pair stays up at least 0.8 s before the next one replaces it. With **Settings → Stream
  words** off, each pair appears whole when its first word is spoken.
- Each line starts with its language (`[DE]`), a dash or nothing, as picked under **Settings → Line
  prefix**.
- The track picked in YouTube's CC menu is the original. If it is already in the output language,
  YouTube's own captions show unchanged.
- Changing a setting reloads the captions in open YouTube tabs; YouTube briefly shows its
  track-name banner, as it does whenever captions load.

## Scripts

| Command           | Does                                      |
| ----------------- | ----------------------------------------- |
| `npm test`        | caption merging and parsing tests         |
| `npm run compile` | type-check                                |
| `npm run build`   | production build in `.output/chrome-mv3`  |
| `npm run zip`     | zipped build for the Chrome Web Store     |
| `npm run icons`   | redraws the toolbar icons in `public/icon` |

## Renaming

"Dualine" is a placeholder. The name lives in `wxt.config.ts` (`manifest.name`), `APP_NAME` in
`src/entrypoints/popup/ui.tsx` and the popup's `index.html`; the icon is drawn by
`scripts/generate-icons.mjs`.

## Limits

- Other extensions that rewrite YouTube captions can get in the way; turn them off while testing.
- The extension relies on YouTube's internal caption format and `tlang` translation, which YouTube can
  change without notice.
