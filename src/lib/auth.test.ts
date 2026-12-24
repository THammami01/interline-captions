import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CODE_LIFETIME_MS,
  endSession,
  isCodeAlive,
  isValidEmail,
  normalizeEmail,
  recordUpdatesConsent,
  resendWaitSeconds,
  sendCode,
  SignInError,
  updatesConsentText,
  verifyCode,
} from './auth';

const backend = vi.hoisted(() => ({
  configured: true,
  auth: { signInWithOtp: vi.fn(), verifyOtp: vi.fn(), signOut: vi.fn(), updateUser: vi.fn() },
}));

vi.mock('./backend', () => ({
  isBackendConfigured: () => backend.configured,
  supabase: () => ({ auth: backend.auth }),
}));

/** The problem a sign-in request failed with, or 'ok'. */
function outcome(request: Promise<unknown>): Promise<string> {
  return request.then(
    () => 'ok',
    (error: unknown) => (error instanceof SignInError ? error.problem : `not a SignInError: ${String(error)}`),
  );
}

describe('auth', () => {
  beforeEach(() => {
    backend.configured = true;
    vi.resetAllMocks();
  });

  it('asks Supabase to email a code, making the account the first time', async () => {
    backend.auth.signInWithOtp.mockResolvedValue({ data: { user: null, session: null }, error: null });
    await sendCode('alex@example.com');
    expect(backend.auth.signInWithOtp).toHaveBeenCalledWith({
      email: 'alex@example.com',
      options: { shouldCreateUser: true },
    });
  });

  it('says why a code could not be sent', async () => {
    const failing = (error: object) => {
      backend.auth.signInWithOtp.mockResolvedValueOnce({ data: { user: null, session: null }, error });
      return outcome(sendCode('alex@example.com'));
    };
    expect(await failing({ status: 429, code: 'over_email_send_rate_limit' })).toBe('too-soon');
    expect(await failing({ status: 400, code: 'email_address_invalid' })).toBe('bad-email');
    expect(await failing({ status: 403, message: "Temporary email addresses can't be used." })).toBe('temporary-email');
    expect(await failing({ status: 500, code: 'unexpected_failure' })).toBe('failed');
    expect(await failing({ status: 0, name: 'AuthRetryableFetchError' })).toBe('failed'); // offline
  });

  it("gives the account's email for the right code, and null for a wrong or expired one", async () => {
    backend.auth.verifyOtp.mockResolvedValueOnce({
      data: { user: { email: 'alex@example.com' }, session: {} },
      error: null,
    });
    expect(await verifyCode('alex@example.com', '12345678')).toBe('alex@example.com');
    expect(backend.auth.verifyOtp).toHaveBeenCalledWith({ email: 'alex@example.com', token: '12345678', type: 'email' });

    backend.auth.verifyOtp.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { status: 403, code: 'otp_expired' },
    });
    expect(await verifyCode('alex@example.com', '87654321')).toBeNull();
  });

  it('tells a refused code from one that could not be checked', async () => {
    const failing = (error: object) => {
      backend.auth.verifyOtp.mockResolvedValueOnce({ data: { user: null, session: null }, error });
      return outcome(verifyCode('alex@example.com', '12345678'));
    };
    expect(await failing({ status: 429, code: 'over_request_rate_limit' })).toBe('too-soon');
    expect(await failing({ status: 500, code: 'unexpected_failure' })).toBe('failed');
    expect(await failing({ status: 0, name: 'AuthRetryableFetchError' })).toBe('failed');
  });

  it('needs the Supabase project to be set up', async () => {
    backend.configured = false;
    expect(await outcome(sendCode('alex@example.com'))).toBe('unavailable');
    expect(await outcome(verifyCode('alex@example.com', '12345678'))).toBe('unavailable');
    await endSession();
    expect(backend.auth.signInWithOtp).not.toHaveBeenCalled();
    expect(backend.auth.signOut).not.toHaveBeenCalled();
  });

  it("ends only this browser's session, and signs out even when that fails", async () => {
    backend.auth.signOut.mockResolvedValueOnce({ error: null });
    await endSession();
    expect(backend.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    backend.auth.signOut.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(endSession()).resolves.toBeUndefined();
  });

  it('saves a consent to updates on the account, with when and the words agreed to', async () => {
    backend.auth.updateUser.mockResolvedValueOnce({ data: { user: {} }, error: null });
    expect(await recordUpdatesConsent()).toBe(true);
    const { data } = backend.auth.updateUser.mock.calls[0]![0] as { data: Record<string, unknown> };
    expect(data).toEqual({
      email_updates: true,
      email_updates_agreed_at: expect.stringMatching(/^\d{4}-\d\d-\d\dT/),
      email_updates_wording: 'Email me about updates',
      email_updates_language: 'en',
    });
    expect(updatesConsentText()).toBe('Email me about updates');
  });

  it("goes on without the consent when it can't be saved", async () => {
    backend.auth.updateUser.mockResolvedValueOnce({ data: { user: null }, error: { status: 401 } });
    expect(await recordUpdatesConsent()).toBe(false);
    backend.auth.updateUser.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await recordUpdatesConsent()).toBe(false);
    backend.configured = false;
    expect(await recordUpdatesConsent()).toBe(false);
    expect(backend.auth.updateUser).toHaveBeenCalledTimes(2);
  });

  it('stops waiting for the consent to be saved after five seconds', async () => {
    vi.useFakeTimers();
    try {
      backend.auth.updateUser.mockReturnValueOnce(new Promise(() => {}));
      const saved = recordUpdatesConsent();
      await vi.advanceTimersByTimeAsync(4999);
      let settled = false;
      void saved.then(() => (settled = true));
      await Promise.resolve();
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(await saved).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('checks and tidies email addresses', () => {
    expect(normalizeEmail('  Alex@Example.COM ')).toBe('alex@example.com');
    expect(isValidEmail(' alex@example.com ')).toBe(true);
    expect(isValidEmail('alex@example')).toBe(false);
    expect(isValidEmail('alex example.com')).toBe(false);
  });

  it('lets a new code be sent after a minute, as Supabase does', () => {
    const sentAt = 1_000_000;
    expect(resendWaitSeconds(sentAt, sentAt)).toBe(60);
    expect(resendWaitSeconds(sentAt, sentAt + 100)).toBe(60);
    expect(resendWaitSeconds(sentAt, sentAt + 59_001)).toBe(1);
    expect(resendWaitSeconds(sentAt, sentAt + 60_000)).toBe(0);
    expect(resendWaitSeconds(sentAt, sentAt - 5_000)).toBe(60); // clock turned back
  });

  it('keeps a sent code usable for ten minutes', () => {
    const sentAt = 1_000_000;
    expect(isCodeAlive(sentAt, sentAt)).toBe(true);
    expect(isCodeAlive(sentAt, sentAt + CODE_LIFETIME_MS - 1)).toBe(true);
    expect(isCodeAlive(sentAt, sentAt + CODE_LIFETIME_MS)).toBe(false);
    expect(isCodeAlive(sentAt, sentAt - 1)).toBe(false);
  });
});
