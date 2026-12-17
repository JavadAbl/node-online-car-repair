import { Test } from '@nestjs/testing';
import { InboxEventCron } from './events.cron';
import { CronLockService } from '../cron-lock.service';
import { InboxEventRepository } from '../../event-box-module/Repositories/event-box.repositories';
import { InboxJobProvider } from '../../queue-module/job.provider';
import {
  RMQ_Q_AUTH_ROLE_PERMISSION_CREATE,
  RMQ_Q_AUTH_ROLE_PERMISSION_DELETE,
  RMQ_Q_CUSTOMER_CREATE,
  RMQ_Q_CUSTOMER_UPDATE,
  RMQ_Q_SERVICE_CREATE,
  RMQ_Q_SERVICE_UPDATE,
  RMQ_Q_TECHNICIAN_CREATE,
  RMQ_Q_TECHNICIAN_UPDATE,
} from '../../rmq-module/config/rmq.config';

// InboxEventRepository transitively imports the generated Prisma client,
// which jest cannot load in CJS mode; the cron only needs the class token.
jest.mock('../../event-box-module/Repositories/event-box.repositories', () => ({
  InboxEventRepository: class InboxEventRepository {},
  OutboxEventRepository: class OutboxEventRepository {},
}));

describe('vehicle InboxEventCron', () => {
  let cron: InboxEventCron;
  let inboxRep: { findMany: jest.Mock };
  let jobProvider: Record<string, jest.Mock>;

  beforeEach(async () => {
    inboxRep = { findMany: jest.fn() };
    jobProvider = {
      addCustomerCreateJob: jest.fn(),
      addCustomerUpdateJob: jest.fn(),
      addServiceCreateJob: jest.fn(),
      addServiceUpdateJob: jest.fn(),
      addTechnicianCreateJob: jest.fn(),
      addTechnicianUpdateJob: jest.fn(),
      addRolePermissionCreateJob: jest.fn(),
      addRolePermissionDeleteJob: jest.fn(),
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
      { id: 5, queue: RMQ_Q_TECHNICIAN_CREATE },
      { id: 6, queue: RMQ_Q_TECHNICIAN_UPDATE },
      { id: 7, queue: RMQ_Q_AUTH_ROLE_PERMISSION_CREATE },
      { id: 8, queue: RMQ_Q_AUTH_ROLE_PERMISSION_DELETE },
    ]);

    await cron.handleInboxEvents();

    expect(jobProvider.addCustomerCreateJob).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
    expect(jobProvider.addCustomerUpdateJob).toHaveBeenCalledWith(expect.objectContaining({ id: 2 }));
    expect(jobProvider.addServiceCreateJob).toHaveBeenCalledWith(expect.objectContaining({ id: 3 }));
    expect(jobProvider.addServiceUpdateJob).toHaveBeenCalledWith(expect.objectContaining({ id: 4 }));
    expect(jobProvider.addTechnicianCreateJob).toHaveBeenCalledWith(expect.objectContaining({ id: 5 }));
    expect(jobProvider.addTechnicianUpdateJob).toHaveBeenCalledWith(expect.objectContaining({ id: 6 }));
    expect(jobProvider.addRolePermissionCreateJob).toHaveBeenCalledWith(expect.objectContaining({ id: 7 }));
    expect(jobProvider.addRolePermissionDeleteJob).toHaveBeenCalledWith(expect.objectContaining({ id: 8 }));
  });

  it('fixes the legacy bug: service/technician-update rows now dispatch (queue name, not routing key)', async () => {
    // Legacy cron matched event.queue against RMQ_Q_RK_* routing keys —
    // service/technician updates never matched and sat Pending forever.
    inboxRep.findMany.mockResolvedValue([
      { id: 9, queue: RMQ_Q_SERVICE_UPDATE },
      { id: 10, queue: RMQ_Q_TECHNICIAN_UPDATE },
    ]);

    await cron.handleInboxEvents();

    expect(jobProvider.addServiceUpdateJob).toHaveBeenCalledWith(expect.objectContaining({ id: 9 }));
    expect(jobProvider.addTechnicianUpdateJob).toHaveBeenCalledWith(expect.objectContaining({ id: 10 }));
  });

  it('ignores unknown queues and empty sweeps', async () => {
    inboxRep.findMany.mockResolvedValue([{ id: 5, queue: 'mystery.queue' }]);
    await cron.handleInboxEvents();
    for (const spy of Object.values(jobProvider)) expect(spy).not.toHaveBeenCalled();
  });
});
