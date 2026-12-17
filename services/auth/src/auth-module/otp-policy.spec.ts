import { evaluateSend, evaluateVerify, OTP_POLICY } from './otp-policy';

describe('otp-policy (pure decision matrix)', () => {
  describe('evaluateSend', () => {
    it('allows when no cooldown and under the window cap', () => {
      expect(evaluateSend({ cooldownActive: false, sendsInWindow: 0 })).toEqual({ allow: true });
      expect(evaluateSend({ cooldownActive: false, sendsInWindow: OTP_POLICY.MAX_SENDS_PER_WINDOW - 1 })).toEqual({
        allow: true,
      });
    });

    it('blocks while the cooldown is active (reason: cooldown)', () => {
      const decision = evaluateSend({ cooldownActive: true, sendsInWindow: 0 });
      expect(decision).toMatchObject({
        allow: false,
        status: 429,
        reason: 'cooldown',
        retryAfterSeconds: OTP_POLICY.RESEND_COOLDOWN_SECONDS,
      });
    });

    it('blocks at the window cap even without cooldown (reason: window_exceeded)', () => {
      const decision = evaluateSend({ cooldownActive: false, sendsInWindow: OTP_POLICY.MAX_SENDS_PER_WINDOW });
      expect(decision).toEqual({ allow: false, status: 429, reason: 'window_exceeded' });
    });
  });

  describe('evaluateVerify', () => {
    it('returns no_code when nothing is cached', () => {
      expect(evaluateVerify({ cachedOtp: null, submitted: '123456', failedAttempts: 0 })).toEqual({
        kind: 'no_code',
      });
    });

    it('returns match on the correct code', () => {
      expect(evaluateVerify({ cachedOtp: '123456', submitted: '123456', failedAttempts: 2 })).toEqual({
        kind: 'match',
      });
    });

    it('counts down attempts on wrong codes', () => {
      const decision = evaluateVerify({ cachedOtp: '123456', submitted: '000000', failedAttempts: 0 });
      expect(decision).toEqual({ kind: 'wrong', attemptsLeft: OTP_POLICY.MAX_VERIFY_ATTEMPTS - 1 });
    });

    it('returns wrong_final when the miss exhausts the budget (code must be voided)', () => {
      const decision = evaluateVerify({
        cachedOtp: '123456',
        submitted: '000000',
        failedAttempts: OTP_POLICY.MAX_VERIFY_ATTEMPTS - 1,
      });
      expect(decision).toEqual({ kind: 'wrong_final' });
    });
  });
});
