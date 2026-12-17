// otp-store.ts
// Redis-backed storage for the OTP flow. All keys are namespaced per mobile:
//   otp:{mobile}      the active code (TTL = OTP_TTL_SECONDS)
//   otp:cd:{mobile}   resend cooldown marker (TTL = RESEND_COOLDOWN_SECONDS)
//   otp:send:{mobile} send counter over the sliding window (TTL = SEND_WINDOW_SECONDS)
//   otp:att:{mobile}  failed verify attempts (TTL = ATTEMPTS_TTL_SECONDS)

import { Injectable } from '@nestjs/common';
import { RedisService } from './redis.service';
import { OTP_POLICY } from '../../auth-module/otp-policy';

@Injectable()
export class OtpStore {
  constructor(private readonly redis: RedisService) {}

  private get cacheClient() {
    return this.redis.client;
  }

  /** Active code for the mobile, or null when expired/voided/never issued. */
  async getCode(mobile: string): Promise<string | null> {
    const value = await this.cacheClient.get(`otp:${mobile}`);
    return value ?? null;
  }

  async setCode(mobile: string, code: string): Promise<void> {
    await this.cacheClient.setEx(`otp:${mobile}`, OTP_POLICY.OTP_TTL_SECONDS, code);
  }

  async deleteCode(mobile: string): Promise<void> {
    await this.cacheClient.del(`otp:${mobile}`);
  }

  /** True while the resend cooldown for this mobile is active. */
  async hasCooldown(mobile: string): Promise<boolean> {
    return (await this.cacheClient.exists(`otp:cd:${mobile}`)) === 1;
  }

  /** Starts the resend cooldown (no-op if one is already running). */
  async startCooldown(mobile: string): Promise<void> {
    // SET key value NX EX seconds — only sets when no cooldown is active.
    await this.cacheClient.sendCommand([
      'SET',
      `otp:cd:${mobile}`,
      '1',
      'NX',
      'EX',
      String(OTP_POLICY.RESEND_COOLDOWN_SECONDS),
    ]);
  }

  /** Send counter over the sliding window (0 when none recorded). */
  async getSendCount(mobile: string): Promise<number> {
    const value = await this.cacheClient.get(`otp:send:${mobile}`);
    return value ? Number(value) : 0;
  }

  /**
   * Increments the send counter; arms the window TTL on the first hit.
   * Returns the counter value AFTER the increment.
   */
  async incrSendCount(mobile: string): Promise<number> {
    const key = `otp:send:${mobile}`;
    const count = await this.cacheClient.incr(key);
    if (count === 1) {
      // EXPIRE NX: keep an existing TTL if a previous race already armed one.
      await this.cacheClient.expire(key, OTP_POLICY.SEND_WINDOW_SECONDS, 'NX');
    }
    return count;
  }

  /** Failed verify attempts recorded for the mobile (0 when none). */
  async getFailedAttempts(mobile: string): Promise<number> {
    const value = await this.cacheClient.get(`otp:att:${mobile}`);
    return value ? Number(value) : 0;
  }

  /** Records one more failed attempt. Returns the updated count. */
  async incrFailedAttempts(mobile: string): Promise<number> {
    const key = `otp:att:${mobile}`;
    const count = await this.cacheClient.incr(key);
    if (count === 1) {
      await this.cacheClient.expire(key, OTP_POLICY.ATTEMPTS_TTL_SECONDS, 'NX');
    }
    return count;
  }

  /** Clears attempt history (after a successful verify or when issuing a new code). */
  async resetFailedAttempts(mobile: string): Promise<void> {
    await this.cacheClient.del(`otp:att:${mobile}`);
  }
}
