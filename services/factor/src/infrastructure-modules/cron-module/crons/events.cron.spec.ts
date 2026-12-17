import { Test } from '@nestjs/testing';
import { InboxEventCron } from './events.cron';
import { CronLockService } from '../cron-lock.service';
import { InboxEventRepository } from '../../event-box-module/Repositories/event-box.repositories';
import { InboxJobProvider } from '../../queue-module/job.provider';
import {
  RMQ_Q_CUSTOMER_CREATE,
  RMQ_Q_CUSTOMER_UPDATE,
  RMQ_Q_SERVICE_CREATE,
  RMQ_Q_SERVICE_UPDATE,
} from '../../rmq-module/config/rmq.config';

describe('factor InboxEventCron', () => {
  let cron: InboxEventCron;
  let inboxRep: { findMany: jest.Mock };
  let jobProvider: {
    addCustomerCreateJob: jest.Mock;
    addCustomerUpdateJob: jest.Mock;
    addServiceCreateJob: jest.Mock;
    addServiceUpdateJob: jest.Mock;
  };

  beforeEach(async () => {
    inboxRep = { findMany: jest.fn() };
    jobProvider = {
      addCustomerCreateJob: jest.fn(),
      addCustomerUpdateJob: jest.fn(),
      addServiceCreateJob: jest.fn(),
      addServiceUpdateJob: jest.fn(),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        InboxEventCron,
        CronLockService,
        { provide: InboxEventRepository, useValue: inboxRep },
        { provide: InboxJobProvider, useValue: jobProvider },
      ],
    }).compile();

    cron = moduleRef.get(InboxEventCron);
  });

  it('dispatches every event by its queue name to the right Bull queue', async () => {
    inboxRep.findMany.mockResolvedValue([
      { id: 1, queue: RMQ_Q_CUSTOMER_CREATE },
      { id: 2, queue: RMQ_Q_CUSTOMER_UPDATE },
      { id: 3, queue: RMQ_Q_SERVICE_CREATE },
      { id: 4, queue: RMQ_Q_SERVICE_UPDATE },
    ]);

    await cron.handleInboxEvents();

    expect(jobProvider.addCustomerCreateJob).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
    expect(jobProvider.addCustomerUpdateJob).toHaveBeenCalledWith(expect.objectContaining({ id: 2 }));
    expect(jobProvider.addServiceCreateJob).toHaveBeenCalledWith(expect.objectContaining({ id: 3 }));
    expect(jobProvider.addServiceUpdateJob).toHaveBeenCalledWith(expect.objectContaining({ id: 4 }));
  });

  it('fixes the legacy bug: service-update rows now dispatch (queue name, not routing key)', async () => {
    // Legacy cron matched event.queue against RMQ_Q_RK_SERVICE_UPDATE (the
    // routing key), which never matched the stored queue name, leaving rows
    // Pending forever. The new cron matches the queue name.
    inboxRep.findMany.mockResolvedValue([{ id: 9, queue: RMQ_Q_SERVICE_UPDATE }]);

    await cron.handleInboxEvents();

    expect(jobProvider.addServiceUpdateJob).toHaveBeenCalledWith(expect.objectContaining({ id: 9 }));
  });

  it('ignores events for unknown queues and sweeps nothing when empty', async () => {
    inboxRep.findMany.mockResolvedValue([{ id: 5, queue: 'mystery.queue' }]);
    await cron.handleInboxEvents();
    expect(jobProvider.addCustomerCreateJob).not.toHaveBeenCalled();
    expect(jobProvider.addServiceCreateJob).not.toHaveBeenCalled();

    inboxRep.findMany.mockResolvedValue([]);
    await cron.handleInboxEvents();
    expect(jobProvider.addCustomerCreateJob).not.toHaveBeenCalled();
  });
});
