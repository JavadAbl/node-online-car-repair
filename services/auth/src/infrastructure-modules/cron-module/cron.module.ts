import { Injectable } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { ScheduleModule } from '@nestjs/schedule';
import { Module } from '@nestjs/common';
import { AuthService } from '../../auth-module/auth.service';

/**
 * Refresh-token pruning (legacy index.ts scheduleRefreshTokenPruning):
 * every 6h delete rows whose tokens can no longer be replayed anyway.
 * Best-effort semantics preserved — the sweep never throws (errors are
 * logged, not propagated) and never holds the process open.
 */
@Injectable()
export class RefreshTokenPruneCron {
  constructor(private readonly authService: AuthService) {}

  @Interval(6 * 60 * 60 * 1000)
  async prune() {
    try {
      const removed = await this.authService.pruneExpiredRefreshTokens();
      if (removed > 0) console.log(`[prune] removed ${removed} expired refresh-token rows`);
    } catch (error: any) {
      console.error('[prune] failed:', error?.message ?? error);
    }
  }
}

@Module({
  imports: [ScheduleModule.forRoot()],
  providers: [RefreshTokenPruneCron],
})
export class CronModule {}
