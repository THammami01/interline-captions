# Interline

A Chrome extension that shows YouTube captions in several languages at once, one line per language,
inside YouTube's own caption box. Built with TypeScript, React and [WXT](https://wxt.dev) (Vite) on Manifest V3, tested with Vitest.
Sign-in runs on [Supabase](https://supabase.com), with emails sent through [Resend](https://resend.com).

<p align="center">
  <img width="400" src="https://github.com/user-attachments/assets/dfa1092a-c711-44f9-a0ab-12d635499c6c" alt="The popup: signed out, signed in, sign-in by emailed code, and Settings">
</p>

▶ Watch the demo (22 s)

https://github.com/user-attachments/assets/76ec6f35-8582-44c0-a1e9-3025400bce67

- Pick up to five languages and their order. YouTube translates the captions into each one.
- Add the language picked in YouTube's CC menu as a last line, or leave it out.
- Start each line with its language (`[EN]`), a dash or nothing.
- Make every line read left to right or right to left.
- See auto-generated captions word by word as they're spoken, or a whole line at a time.
- Put the captions in any corner, or centred at the top or bottom.
- Free once you sign in, and a switch turns it off.

## How it works

- Interline answers YouTube's own caption request with every chosen language, so YouTube draws the lines in its caption box, with your caption settings.
- You sign in with an 8-digit code sent to your email, with no password. Supabase Auth sends it from a custom template; each code works once and expires after 10 minutes.
- Temporary email addresses can't sign up. A Supabase Auth hook, written as a Postgres function, checks new addresses against the 11,000+ domains of the [disposable-email-domains](https://github.com/disposable-email-domains/disposable-email-domains) list, subdomains included. A pg_cron job downloads the latest list every week. The SQL and the email template are in [`supabase/`](supabase).
- Sign-in codes and update emails each have their own checkbox, and only codes are required. A yes to updates is saved on the Supabase account, with its date and wording.
- Settings stay in Chrome's storage. Interline needs only the `storage` permission and access to YouTube, and collects no analytics. See the [privacy policy](PRIVACY.md).
