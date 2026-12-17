import { Test } from '@nestjs/testing';
import { InboxEventCron } from './events.cron';
import { CronLockService } from '../cron-lock.service';
import { InboxEventRepository } from '../../event-box-module/Repositories/inbox-event.repository';
import { EmailJobProvider } from '../../queue-module/job.provider';
import {
  RMQ_QUEUE_EMAIL_VERIFICATION,
  RMQ_QUEUE_EMAIL_WELCOME,
} from '../../rmq-module/config/rmq.config';

describe('InboxEventCron', () => {
  let cron: InboxEventCron;
  let inboxRep: { findMany: jest.Mock };
  let jobProvider: { addEmailVerificationJob: jest.Mock; addEmailWelcomeJob: jest.Mock };

  beforeEach(async () => {
    inboxRep = { findMany: jest.fn() };
    jobProvider = {
      addEmailVerificationJob: jest.fn(),
      addEmailWelcomeJob: jest.fn(),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        InboxEventCron,
        CronLockService,
        { provide: InboxEventRepository, useValue: inboxRep },
        { provide: EmailJobProvider, useValue: jobProvider },
      ],
    }).compile();

    cron = moduleRef.get<InboxEventCron>(InboxEventCron);
  });

  it('dispatches verification and welcome events to the right queues', async () => {
    inboxRep.findMany.mockResolvedValue([
      { id: 1, queue: RMQ_QUEUE_EMAIL_VERIFICATION },
      { id: 2, queue: RMQ_QUEUE_EMAIL_WELCOME },
    ]);

    await cron.handleInboxEvents();

    expect(jobProvider.addEmailVerificationJob).toHaveBeenCalledWith(
      expect.objectContaining({ id: 1, queue: RMQ_QUEUE_EMAIL_VERIFICATION }),
    );
    expect(jobProvider.addEmailWelcomeJob).toHaveBeenCalledWith(
      expect.objectContaining({ id: 2, queue: RMQ_QUEUE_EMAIL_WELCOME }),
    );
  });

  it('ignores events for unknown queues', async () => {
    inboxRep.findMany.mockResolvedValue([{ id: 3, queue: 'some_other_queue' }]);

    await cron.handleInboxEvents();

    expect(jobProvider.addEmailVerificationJob).not.toHaveBeenCalled();
    expect(jobProvider.addEmailWelcomeJob).not.toHaveBeenCalled();
  });

  it('does not enqueue anything when there are no pending events', async () => {
    inboxRep.findMany.mockResolvedValue([]);

    await cron.handleInboxEvents();

    expect(jobProvider.addEmailVerificationJob).not.toHaveBeenCalled();
    expect(jobProvider.addEmailWelcomeJob).not.toHaveBeenCalled();
  });
});
