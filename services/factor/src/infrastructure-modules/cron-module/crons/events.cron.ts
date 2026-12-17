import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InboxEventRepository } from '../../event-box-module/Repositories/event-box.repositories';
import { CronLockService } from '../cron-lock.service';
import { InboxJobProvider } from '../../queue-module/job.provider';
import {
  RMQ_Q_CUSTOMER_CREATE,
  RMQ_Q_CUSTOMER_UPDATE,
  RMQ_Q_SERVICE_CREATE,
  RMQ_Q_SERVICE_UPDATE,
} from '../../rmq-module/config/rmq.config';

/**
 * Inbox sweep (legacy: node-cron EVERY_10_SECONDS + locking wrapper): every
 * 10s move Pending InboxEvent rows into the Bull queue matching their queue
 * name. Dispatching is by InboxEvent.queue, which the RMQ consumer stores as
 * the consuming QUEUE name — NOT the routing key. (The legacy cron matched
 * service-update rows against the routing key `RMQ_Q_RK_SERVICE_UPDATE`,
 * which never equals the stored queue `factor.api-service.update`, so those
 * rows sat Pending forever; fixed here and called out in the PR.)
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

          default:
            break;
        }
      }
    });
  }
}
