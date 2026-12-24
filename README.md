<a href="https://builtby.tarekhammami.com/interline">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset=".github/hero-still.webp">
    <img src=".github/hero.webp" width="100%" alt="A lake at dusk, with captions in English, German and French lighting up word by word: “YouTube captions in three languages at once”.">
  </picture>
</a>

# Interline

A Chrome extension that shows YouTube captions in several languages at once, one line per language,
inside YouTube's own caption box.

Great for practising a language you're learning: watch videos in that language and read each line in the original with your own language right under it, or follow along in several languages at once.

Made mainly for personal use. Built with TypeScript, React and [WXT](https://wxt.dev) (Vite) on Manifest V3, tested with Vitest.
Sign-in runs on [Supabase](https://supabase.com), with emails sent through [Resend](https://resend.com).

<p align="center">
  <img width="400" src="https://github.com/user-attachments/assets/320249bb-1ba7-4af2-90e2-ec0231764bb9" alt="The popup: signed out, signed in, sign-in by emailed code, and Settings">
</p>

▶ Watch the demo (9 s)

https://github.com/user-attachments/assets/a020292b-13b4-41ba-b5ce-16c7382dc502

- Pick up to five languages and their order. YouTube translates the captions into each one.
- Add the language picked in YouTube's CC menu as a last line, or leave it out.
- Start each line with its language (`[EN]`), a dash or nothing.
- Make every line read left to right or right to left.
- See auto-generated captions word by word as they're spoken, or a whole line at a time, optionally lighting up each word as it's spoken.
- Put the captions in any corner, or centred at the top or bottom.
- The extension speaks your browser's language: English and 20 others, including Arabic laid out right to left.
- Free once you sign in, and a switch turns it off.

## How it works

- Interline answers YouTube's own caption request with every chosen language, so YouTube draws the lines in its caption box, with your caption settings.
- You sign in with an 8-digit code sent to your email, with no password. Supabase Auth sends it from a custom template; each code works once and expires after 10 minutes.
- Temporary email addresses can't sign up. A Supabase Auth hook, written as a Postgres function, checks new addresses against the 11,000+ domains of the [disposable-email-domains](https://github.com/disposable-email-domains/disposable-email-domains) list, subdomains included. A pg_cron job downloads the latest list every week. The SQL and the email template are in [`supabase/`](supabase).
- Sign-in codes and update emails each have their own checkbox, and only codes are required. A yes to updates is saved on the Supabase account, with its date and wording.
- Settings stay in Chrome's storage. Interline needs only the `storage` permission and access to YouTube, and collects no analytics. See the [privacy policy](PRIVACY.md).

## Changelog

**0.2.0** · 24 December 2026
- Stream words has two new styles, Fill and Word: every line shows whole at once and the spoken words light up, staying lit or only while spoken. Translated lines light up at the same pace.
- The popup and the sign-in button on videos follow the browser's language, in 21 languages; the language lists use the browser's own names.

**0.1.0** · 20 December 2026, first Chrome Web Store release
- Captions in up to five languages in your order, one line each inside YouTube's own caption box, plus the CC menu's language as a last line.
- Dragged auto-captions stay where you put them.
- Settings for the line prefix, text direction, word streaming and caption position, an on/off switch, and Reset to defaults.
- Sign-in with an emailed 8-digit code; temporary email addresses can't sign up, and the blocklist refreshes weekly.
- Separate opt-in for update emails, and a privacy policy.
