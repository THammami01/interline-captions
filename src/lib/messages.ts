/** Sent by the button on YouTube's player; the background opens the popup at the sign-in form. */
export const OPEN_SIGN_IN = 'interline:open-sign-in';

export interface OpenSignInMessage {
  type: typeof OPEN_SIGN_IN;
}

export function isOpenSignIn(message: unknown): message is OpenSignInMessage {
  return typeof message === 'object' && message !== null && (message as { type?: unknown }).type === OPEN_SIGN_IN;
}
