import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { type Queue } from 'bull';
import {
  JOB_EVENT_CUSTOMER_CREATE,
  JOB_EVENT_CUSTOMER_UPDATE,
  JOB_EVENT_SERVICE_CREATE,
  JOB_EVENT_SERVICE_UPDATE,
  QUEUE_EVENT_CUSTOMER_CREATE,
  QUEUE_EVENT_CUSTOMER_UPDATE,
  QUEUE_EVENT_SERVICE_CREATE,
  QUEUE_EVENT_SERVICE_UPDATE,
} from './config/queue.config';
import { InboxEvent } from 'src/infrastructure/database/generated/prisma/client';

@Injectable()
export class InboxJobProvider {
  constructor(
    @InjectQueue(QUEUE_EVENT_CUSTOMER_CREATE) private readonly customerCreateQueue: Queue,
    @InjectQueue(QUEUE_EVENT_CUSTOMER_UPDATE) private readonly customerUpdateQueue: Queue,
    @InjectQueue(QUEUE_EVENT_SERVICE_CREATE) private readonly serviceCreateQueue: Queue,
    @InjectQueue(QUEUE_EVENT_SERVICE_UPDATE) private readonly serviceUpdateQueue: Queue,
  ) {}

  async addCustomerCreateJob(event: InboxEvent) {
    await this.customerCreateQueue.add(JOB_EVENT_CUSTOMER_CREATE, event, {
      removeOnComplete: true,
      removeOnFail: true,
    });
  }

  async addCustomerUpdateJob(event: InboxEvent) {
    await this.customerUpdateQueue.add(JOB_EVENT_CUSTOMER_UPDATE, event, {
      removeOnComplete: true,
      removeOnFail: true,
    });
  }

  async addServiceCreateJob(event: InboxEvent) {
    await this.serviceCreateQueue.add(JOB_EVENT_SERVICE_CREATE, event, {
      removeOnComplete: true,
      removeOnFail: true,
    });
  }

  async addServiceUpdateJob(event: InboxEvent) {
    await this.serviceUpdateQueue.add(JOB_EVENT_SERVICE_UPDATE, event, {
      removeOnComplete: true,
      removeOnFail: true,
    });
  }
}
