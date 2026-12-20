/** Sent by the button on YouTube's player; the background opens the popup at the sign-in form. */
export const OPEN_SIGN_IN = 'interline:open-sign-in';

export interface OpenSignInMessage {
  type: typeof OPEN_SIGN_IN;
}

export function isOpenSignIn(message: unknown): message is OpenSignInMessage {
  return typeof message === 'object' && message !== null && (message as { type?: unknown }).type === OPEN_SIGN_IN;
}

/** Sent by the popup's "Continue with Google". The background signs in: the popup closes when Google's window opens. */
export const GOOGLE_SIGN_IN = 'interline:google-sign-in';

export interface GoogleSignInMessage {
  type: typeof GOOGLE_SIGN_IN;
}

export function isGoogleSignIn(message: unknown): message is GoogleSignInMessage {
  return typeof message === 'object' && message !== null && (message as { type?: unknown }).type === GOOGLE_SIGN_IN;
}
