import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CODE_LIFETIME_MS,
  isCodeAlive,
  isValidEmail,
  normalizeEmail,
  resendWaitSeconds,
  sendCode,
  TEST_CODE,
  verifyCode,
} from './auth';

describe('auth', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  /** Runs a request to the end without waiting for its pretend network time. */
  async function settle<T>(request: Promise<T>): Promise<T> {
    await vi.runAllTimersAsync();
    return request;
  }

  it('accepts only the test code for now', async () => {
    expect(TEST_CODE).toBe('000000');
    await settle(sendCode('alex@example.com'));
    expect(await settle(verifyCode('alex@example.com', '000000'))).toBe(true);
    expect(await settle(verifyCode('alex@example.com', '123456'))).toBe(false);
    expect(await settle(verifyCode('alex@example.com', ''))).toBe(false);
  });

  it('checks and tidies email addresses', () => {
    expect(normalizeEmail('  Alex@Example.COM ')).toBe('alex@example.com');
    expect(isValidEmail(' alex@example.com ')).toBe(true);
    expect(isValidEmail('alex@example')).toBe(false);
    expect(isValidEmail('alex example.com')).toBe(false);
  });

  it('lets a new code be sent after 30 seconds', () => {
    const sentAt = 1_000_000;
    expect(resendWaitSeconds(sentAt, sentAt)).toBe(30);
    expect(resendWaitSeconds(sentAt, sentAt + 100)).toBe(30);
    expect(resendWaitSeconds(sentAt, sentAt + 29_001)).toBe(1);
    expect(resendWaitSeconds(sentAt, sentAt + 30_000)).toBe(0);
    expect(resendWaitSeconds(sentAt, sentAt - 5_000)).toBe(30); // clock turned back
  });

  it('keeps a sent code usable for ten minutes', () => {
    const sentAt = 1_000_000;
    expect(isCodeAlive(sentAt, sentAt)).toBe(true);
    expect(isCodeAlive(sentAt, sentAt + CODE_LIFETIME_MS - 1)).toBe(true);
    expect(isCodeAlive(sentAt, sentAt + CODE_LIFETIME_MS)).toBe(false);
    expect(isCodeAlive(sentAt, sentAt - 1)).toBe(false);
  });
});
