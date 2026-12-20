import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { SignInError } from './auth';
import { googleAuthUrl, idTokenFrom, randomNonce, sha256Hex, signInWithGoogle } from './google-sign-in';

const backend = vi.hoisted(() => ({
  configured: true,
  auth: { signInWithIdToken: vi.fn() },
}));

vi.mock('./backend', () => ({
  GOOGLE_CLIENT_ID: 'client-1.apps.googleusercontent.com',
  isBackendConfigured: () => backend.configured,
  isGoogleSignInConfigured: () => backend.configured,
  supabase: () => ({ auth: backend.auth }),
}));

const REDIRECT_URI = 'https://abcdefghijklmnop.chromiumapp.org/';

/** Chrome's launchWebAuthFlow, in its promise form. */
function mockLaunch() {
  type Launch = (details: { url: string; interactive?: boolean }) => Promise<string | undefined>;
  return vi.spyOn(fakeBrowser.identity, 'launchWebAuthFlow') as unknown as MockInstance<Launch>;
}

/** The problem Google sign-in failed with, or the email it gave. */
function outcome(request: Promise<string>): Promise<string> {
  return request.then(
    (email) => email,
    (error: unknown) => (error instanceof SignInError ? error.problem : `not a SignInError: ${String(error)}`),
  );
}

describe('Google sign-in', () => {
  beforeEach(() => {
    backend.configured = true;
    vi.resetAllMocks();
    vi.spyOn(fakeBrowser.identity, 'getRedirectURL').mockReturnValue(REDIRECT_URI);
  });

  it('asks Google for an ID token carrying the nonce, sent back to the extension', () => {
    const url = new URL(googleAuthUrl('client-1.apps.googleusercontent.com', REDIRECT_URI, 'f00d'));
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: 'client-1.apps.googleusercontent.com',
      response_type: 'id_token',
      redirect_uri: REDIRECT_URI,
      scope: 'openid email profile',
      nonce: 'f00d',
      prompt: 'select_account',
    });
  });

  it('reads the ID token Google sends back, and fails on an error instead', () => {
    expect(idTokenFrom(`${REDIRECT_URI}#id_token=eyJ.payload.signature&authuser=0`)).toBe('eyJ.payload.signature');
    expect(() => idTokenFrom(`${REDIRECT_URI}#error=access_denied`)).toThrow(SignInError);
  });

  it('hashes the nonce in lower-case hex SHA-256, as Supabase compares it', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('makes a new random nonce every time', () => {
    const nonce = randomNonce();
    expect(nonce).toMatch(/^[0-9a-f]{64}$/);
    expect(randomNonce()).not.toBe(nonce);
  });

  it("signs in to Supabase with Google's token, giving Google the hash of the nonce Supabase gets", async () => {
    const launch = mockLaunch().mockResolvedValue(`${REDIRECT_URI}#id_token=eyJ.payload.signature`);
    backend.auth.signInWithIdToken.mockResolvedValue({
      data: { user: { email: 'alex@example.com' }, session: {} },
      error: null,
    });

    expect(await signInWithGoogle()).toBe('alex@example.com');

    const [{ url, interactive }] = launch.mock.calls[0]!;
    expect(interactive).toBe(true);
    const asked = new URL(url).searchParams;
    expect(asked.get('redirect_uri')).toBe(REDIRECT_URI);
    const [{ provider, token, nonce }] = backend.auth.signInWithIdToken.mock.calls[0]!;
    expect([provider, token]).toEqual(['google', 'eyJ.payload.signature']);
    expect(asked.get('nonce')).toBe(await sha256Hex(nonce));
  });

  it("counts a closed Google window as cancelled, and Supabase refusing the token as failed", async () => {
    const launch = mockLaunch();
    launch.mockRejectedValueOnce(new Error('The user did not approve access.'));
    expect(await outcome(signInWithGoogle())).toBe('cancelled');

    launch.mockResolvedValueOnce(`${REDIRECT_URI}#id_token=eyJ.payload.signature`);
    backend.auth.signInWithIdToken.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { status: 400, code: 'bad_jwt' },
    });
    expect(await outcome(signInWithGoogle())).toBe('failed');
    expect(launch).toHaveBeenCalledTimes(2);
  });

  it('needs Google sign-in to be set up', async () => {
    backend.configured = false;
    const launch = mockLaunch();
    expect(await outcome(signInWithGoogle())).toBe('unavailable');
    expect(launch).not.toHaveBeenCalled();
  });
});
