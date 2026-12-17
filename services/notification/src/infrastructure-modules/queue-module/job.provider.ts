import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { type Queue } from 'bull';
import {
  JOB_EMAIL_VERIFICATION,
  JOB_EMAIL_WELCOME,
  QUEUE_EMAIL_VERIFICATION,
  QUEUE_EMAIL_WELCOME,
} from './config/queue.config';
import { InboxEvent } from 'src/infrastructure/database/generated/prisma/client';

@Injectable()
export class EmailJobProvider {
  constructor(
    @InjectQueue(QUEUE_EMAIL_VERIFICATION) private readonly emailVerificationQueue: Queue,
    @InjectQueue(QUEUE_EMAIL_WELCOME) private readonly emailWelcomeQueue: Queue,
  ) {}

  /** Enqueue a verification email for a pending InboxEvent row. */
  async addEmailVerificationJob(event: InboxEvent) {
    await this.emailVerificationQueue.add(JOB_EMAIL_VERIFICATION, event, {
      removeOnComplete: true,
      removeOnFail: true,
    });
  }

  /** Enqueue a welcome email for a pending InboxEvent row. */
  async addEmailWelcomeJob(event: InboxEvent) {
    await this.emailWelcomeQueue.add(JOB_EMAIL_WELCOME, event, {
      removeOnComplete: true,
      removeOnFail: true,
    });
  }
}
