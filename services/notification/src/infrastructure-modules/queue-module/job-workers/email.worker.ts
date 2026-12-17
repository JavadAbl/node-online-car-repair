// jobs.processor.ts
import { Processor, Process } from '@nestjs/bull';
import { type Job } from 'bull';
import {
  JOB_EMAIL_VERIFICATION,
  JOB_EMAIL_WELCOME,
  QUEUE_EMAIL_VERIFICATION,
  QUEUE_EMAIL_WELCOME,
} from '../config/queue.config';
import { InboxEventRepository } from '../../event-box-module/Repositories/inbox-event.repository';
import { InboxEvent } from 'src/infrastructure/database/generated/prisma/client';
import { EmailService } from '../../email-module/email.service';

@Processor(QUEUE_EMAIL_VERIFICATION)
export class VerificationEmailWorker {
  constructor(
    private readonly inboxRep: InboxEventRepository,
    private readonly emailService: EmailService,
  ) {}

  @Process(JOB_EMAIL_VERIFICATION)
  async handleEmailVerification(job: Job<InboxEvent>) {
    const { payload, id } = job.data;
    try {
      const parsedPayload = typeof payload === 'string' ? JSON.parse(payload) : payload;
      await this.emailService.sendVerificationEmail(parsedPayload);
      await this.inboxRep.update({ where: { id }, data: { status: 'Handled', handledAt: new Date() } });
    } catch (error) {
      console.error(error);
      await this.inboxRep.update({ where: { id }, data: { status: 'Error' } });
    }
  }
}

@Processor(QUEUE_EMAIL_WELCOME)
export class WelcomeEmailWorker {
  constructor(
    private readonly inboxRep: InboxEventRepository,
    private readonly emailService: EmailService,
  ) {}

  @Process(JOB_EMAIL_WELCOME)
  async handleEmailWelcome(job: Job<InboxEvent>) {
    const { payload, id } = job.data;
    try {
      const parsedPayload = typeof payload === 'string' ? JSON.parse(payload) : payload;
      await this.emailService.sendWelcomeEmail(parsedPayload);
      await this.inboxRep.update({ where: { id }, data: { status: 'Handled', handledAt: new Date() } });
    } catch (error) {
      console.error(error);
      await this.inboxRep.update({ where: { id }, data: { status: 'Error' } });
    }
  }
}
