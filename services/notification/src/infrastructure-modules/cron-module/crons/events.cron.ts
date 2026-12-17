import { Injectable } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { InboxEventRepository } from '../../event-box-module/Repositories/inbox-event.repository';
import { CronLockService } from '../cron-lock.service';
import { EmailJobProvider } from '../../queue-module/job.provider';
import {
  RMQ_QUEUE_EMAIL_VERIFICATION,
  RMQ_QUEUE_EMAIL_WELCOME,
} from '../../rmq-module/config/rmq.config';

/**
 * Inbox sweep (legacy: node-cron EVERY_10_SECONDS + a per-queue dispatch):
 * every 10s, moves PENDING InboxEvent rows into the matching Bull queue.
 * The InboxEventStatus enum value for pending is PENDING.
 */
@Injectable()
export class InboxEventCron {
  constructor(
    private readonly lockService: CronLockService,
    private readonly inboxRep: InboxEventRepository,
    private readonly jobProvider: EmailJobProvider,
  ) {}

  @Interval(10000)
  async handleInboxEvents() {
    await this.lockService.runLocked(this.handleInboxEvents.name, async () => {
      const unhandledEvents = await this.inboxRep.findMany({ where: { status: 'PENDING' } });

      for (const event of unhandledEvents) {
        switch (event.queue) {
          case RMQ_QUEUE_EMAIL_VERIFICATION:
            await this.jobProvider.addEmailVerificationJob(event);
            break;

          case RMQ_QUEUE_EMAIL_WELCOME:
            await this.jobProvider.addEmailWelcomeJob(event);
            break;

          default:
            break;
        }
      }
    });
  }
}
