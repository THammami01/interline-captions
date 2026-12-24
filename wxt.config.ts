import { defineConfig } from 'wxt';

/**
 * The popup's font, copied for the sign-in button on YouTube's player. The
 * popup bundles its own copy; a content script can only point the page at a
 * file of the extension's.
 */
const BUTTON_FONT = {
  source: 'node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2',
  path: 'fonts/jetbrains-mono.woff2',
};

// See https://wxt.dev/api/config.html
export default defineConfig({
  srcDir: 'src',
  // Everything is imported explicitly.
  imports: false,
  modules: ['@wxt-dev/module-react'],
  // `npm run dev` writes a live-reloading build to .output/chrome-mv3-dev.
  // Load that folder in your own Chrome (signed in, with your YouTube settings)
  // instead of letting WXT launch a fresh browser profile.
  webExt: { disabled: true },
  manifest: {
    // In the browser's language, from public/_locales; English when Interline has none for it.
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    permissions: ['storage'],
    web_accessible_resources: [{ resources: [BUTTON_FONT.path], matches: ['https://www.youtube.com/*'] }],
  },
  hooks: {
    'build:publicAssets': (wxt, files) => {
      files.push({ absoluteSrc: `${wxt.config.root}/${BUTTON_FONT.source}`, relativeDest: BUTTON_FONT.path });
    },
    'prepare:publicPaths': (_wxt, paths) => {
      paths.push(BUTTON_FONT.path);
    },
  },
});
