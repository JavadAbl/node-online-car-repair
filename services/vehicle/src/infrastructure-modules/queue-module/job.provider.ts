import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { type Queue } from 'bull';
import { InboxEvent } from 'src/infrastructure/database/generated/prisma/client';
import {
  JOB_EVENT_CUSTOMER_CREATE,
  JOB_EVENT_CUSTOMER_UPDATE,
  JOB_EVENT_ROLE_PERMISSION_CREATE,
  JOB_EVENT_ROLE_PERMISSION_DELETE,
  JOB_EVENT_SERVICE_CREATE,
  JOB_EVENT_SERVICE_UPDATE,
  JOB_EVENT_TECHNICIAN_CREATE,
  JOB_EVENT_TECHNICIAN_UPDATE,
  QUEUE_EVENT_CUSTOMER_CREATE,
  QUEUE_EVENT_CUSTOMER_UPDATE,
  QUEUE_EVENT_ROLE_PERMISSION_CREATE,
  QUEUE_EVENT_ROLE_PERMISSION_DELETE,
  QUEUE_EVENT_SERVICE_CREATE,
  QUEUE_EVENT_SERVICE_UPDATE,
  QUEUE_EVENT_TECHNICIAN_CREATE,
  QUEUE_EVENT_TECHNICIAN_UPDATE,
} from './config/queue.config';

@Injectable()
export class InboxJobProvider {
  constructor(
    @InjectQueue(QUEUE_EVENT_CUSTOMER_CREATE) private readonly customerCreateQueue: Queue,
    @InjectQueue(QUEUE_EVENT_CUSTOMER_UPDATE) private readonly customerUpdateQueue: Queue,
    @InjectQueue(QUEUE_EVENT_SERVICE_CREATE) private readonly serviceCreateQueue: Queue,
    @InjectQueue(QUEUE_EVENT_SERVICE_UPDATE) private readonly serviceUpdateQueue: Queue,
    @InjectQueue(QUEUE_EVENT_TECHNICIAN_CREATE) private readonly technicianCreateQueue: Queue,
    @InjectQueue(QUEUE_EVENT_TECHNICIAN_UPDATE) private readonly technicianUpdateQueue: Queue,
    @InjectQueue(QUEUE_EVENT_ROLE_PERMISSION_CREATE) private readonly rolePermissionCreateQueue: Queue,
    @InjectQueue(QUEUE_EVENT_ROLE_PERMISSION_DELETE) private readonly rolePermissionDeleteQueue: Queue,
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

  async addTechnicianCreateJob(event: InboxEvent) {
    await this.technicianCreateQueue.add(JOB_EVENT_TECHNICIAN_CREATE, event, {
      removeOnComplete: true,
      removeOnFail: true,
    });
  }

  async addTechnicianUpdateJob(event: InboxEvent) {
    await this.technicianUpdateQueue.add(JOB_EVENT_TECHNICIAN_UPDATE, event, {
      removeOnComplete: true,
      removeOnFail: true,
    });
  }

  async addRolePermissionCreateJob(event: InboxEvent) {
    await this.rolePermissionCreateQueue.add(JOB_EVENT_ROLE_PERMISSION_CREATE, event, {
      removeOnComplete: true,
      removeOnFail: true,
    });
  }

  async addRolePermissionDeleteJob(event: InboxEvent) {
    await this.rolePermissionDeleteQueue.add(JOB_EVENT_ROLE_PERMISSION_DELETE, event, {
      removeOnComplete: true,
      removeOnFail: true,
    });
  }
}
