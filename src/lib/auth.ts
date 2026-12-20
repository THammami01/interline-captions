/**
 * Sign-in with a code sent by email. There is no server yet, so for now
 * nothing is sent and the code is always 000000.
 *
 * The commented-out requests mark where a server of ours comes in. The
 * extension can't email anyone itself: an email service's key shipped inside
 * it could be read by anyone who installs it.
 */

/** The code every sign-in takes until codes are emailed for real. */
export const TEST_CODE = '000000';
export const CODE_LENGTH = 6;
/** How long a sent code stays usable. Until then, the popup reopens at the code. */
export const CODE_LIFETIME_MS = 10 * 60 * 1000;
/** How long to wait before another code can be asked for. */
export const RESEND_AFTER_MS = 30 * 1000;
/** Stands in for the time a request takes, so the buttons' busy states show. */
const FAKE_REQUEST_MS = 600;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** An email as it is stored and sent: trimmed and in lower case. */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  return EMAIL_PATTERN.test(normalizeEmail(raw));
}

/** Whether a code sent at `sentAt` can still be entered. */
export function isCodeAlive(sentAt: number, now = Date.now()): boolean {
  return now >= sentAt && now - sentAt < CODE_LIFETIME_MS;
}

/** Whole seconds until another code can be sent; 0 once it can. */
export function resendWaitSeconds(sentAt: number, now = Date.now()): number {
  const left = sentAt + RESEND_AFTER_MS - now;
  return Math.min(RESEND_AFTER_MS / 1000, Math.max(0, Math.ceil(left / 1000)));
}

/** Emails a new sign-in code to `email`. */
export async function sendCode(email: string): Promise<void> {
  // await post('/auth/code', { email });
  void email;
  await fakeRequest();
}

/** Whether `code` is the code last sent to `email`. */
export async function verifyCode(email: string, code: string): Promise<boolean> {
  // const response = await post('/auth/verify', { email, code });
  // return response.ok; // and keep the session token it sends back
  void email;
  await fakeRequest();
  return code === TEST_CODE;
}

function fakeRequest(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, FAKE_REQUEST_MS));
}

// const AUTH_SERVER = 'https://auth.example.com';
//
// async function post(path: string, body: unknown): Promise<Response> {
//   const response = await fetch(new URL(path, AUTH_SERVER), {
//     method: 'POST',
//     headers: { 'content-type': 'application/json' },
//     body: JSON.stringify(body),
//   });
//   // 4xx answers mean a wrong code or address; anything else is the server's problem.
//   if (response.status >= 500) throw new Error(`Sign-in server error ${response.status}`);
//   return response;
// }
