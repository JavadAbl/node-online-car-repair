// otp-mock.ts
// Dev-only mock OTP (no SMS provider yet). When OTP_FIXED_CODE is set and
// NODE_ENV=development, sendOtp stores that fixed code instead of a random
// one — the code still flows through the REAL pipeline (Redis TTL, resend
// cooldown, volume cap, attempt limits), so dev keeps exercising the
// production behavior; only the generated value is predictable.
//
// Production safety: the fixed code is HARD-IGNORED unless NODE_ENV is
// "development". Even if a copy-pasted .env.docker carries OTP_FIXED_CODE
// into a prod deployment (compose prod.yaml forces NODE_ENV=production),
// logins will use real random codes and a loud error is logged at boot.

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isDev } from '../common/config/app.config';
import { AppConfig, ConfigType } from '../common/config/config.type';

@Injectable()
export class OtpMock {
  readonly enabled: boolean;
  readonly code: string | null;
  private readonly raw: string;

  constructor(configService: ConfigService<ConfigType>) {
    this.raw = (configService.get<AppConfig>('app')!.OTP_FIXED_CODE || '').trim();

    /** True when the mock is active (dev + non-empty value). */
    this.enabled = this.raw.length > 0 && isDev();

    /** The fixed code sendOtp must store, or null when disabled. */
    this.code = this.enabled ? this.raw : null;

    // Boot-time diagnostics (evaluated once at construction).
    if (this.raw.length > 0 && !isDev()) {
      console.error(
        '[otp] OTP_FIXED_CODE is set but NODE_ENV is not "development" — ' +
          'the fixed code is IGNORED and real random codes will be issued. ' +
          'Remove OTP_FIXED_CODE from this environment.',
      );
    } else if (this.enabled && !/^\d{6}$/.test(this.raw)) {
      // Not fatal — whatever is set must simply be typed verbatim at verify —
      // but the login UI expects a 6-digit code, so warn about typos early.
      console.warn(
        `[otp] OTP_FIXED_CODE="${this.raw}" is not a 6-digit code; the login UI may reject it. ` +
          'Recommended value: 123456',
      );
    }
  }
}
