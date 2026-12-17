import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InboxEventRepository } from '../../event-box-module/Repositories/event-box.repositories';
import { CronLockService } from '../cron-lock.service';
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

/**
 * Inbox sweep (legacy: node-cron EVERY_10_SECONDS + locking wrapper): every
 * 10s move Pending InboxEvent rows into the Bull queue matching their queue
 * name. Dispatching is by InboxEvent.queue — the consuming QUEUE name the
 * RMQ consumer stores — not the routing key. (The legacy cron matched
 * service/technician-update rows against RMQ_Q_RK_* routing keys, which never
 * equal the stored queue names, so those rows sat Pending forever; fixed
 * here and called out in the PR.)
 */
@Injectable()
export class InboxEventCron {
  constructor(
    private readonly lockService: CronLockService,
    private readonly inboxRep: InboxEventRepository,
    private readonly jobProvider: InboxJobProvider,
  ) {}

  // 6-field expression: second minute hour day month weekday (was
  // node-cron's EVERY_10_SECONDS).
  @Cron('*/10 * * * * *')
  async handleInboxEvents() {
    await this.lockService.runLocked(this.handleInboxEvents.name, async () => {
      const unhandledEvents = await this.inboxRep.findMany({ where: { status: 'Pending' } });

      for (const event of unhandledEvents) {
        switch (event.queue) {
          case RMQ_Q_CUSTOMER_CREATE:
            await this.jobProvider.addCustomerCreateJob(event);
            break;

          case RMQ_Q_CUSTOMER_UPDATE:
            await this.jobProvider.addCustomerUpdateJob(event);
            break;

          case RMQ_Q_SERVICE_CREATE:
            await this.jobProvider.addServiceCreateJob(event);
            break;

          case RMQ_Q_SERVICE_UPDATE:
            await this.jobProvider.addServiceUpdateJob(event);
            break;

          case RMQ_Q_TECHNICIAN_CREATE:
            await this.jobProvider.addTechnicianCreateJob(event);
            break;

          case RMQ_Q_TECHNICIAN_UPDATE:
            await this.jobProvider.addTechnicianUpdateJob(event);
            break;

          case RMQ_Q_AUTH_ROLE_PERMISSION_CREATE:
            await this.jobProvider.addRolePermissionCreateJob(event);
            break;

          case RMQ_Q_AUTH_ROLE_PERMISSION_DELETE:
            await this.jobProvider.addRolePermissionDeleteJob(event);
            break;

          default:
            break;
        }
      }
    });
  }
}
