import { defineConfig } from 'wxt';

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
    name: 'Dualine',
    description: "Original and translated captions together, inside YouTube's own caption box.",
    permissions: ['storage'],
  },
});
