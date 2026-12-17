// jobs.processor.ts
import { Processor, Process } from '@nestjs/bull';
import { type Job } from 'bull';
import {
  JOB_EVENT_CUSTOMER_CREATE,
  JOB_EVENT_CUSTOMER_UPDATE,
  JOB_EVENT_SERVICE_CREATE,
  JOB_EVENT_SERVICE_UPDATE,
  QUEUE_EVENT_CUSTOMER_CREATE,
  QUEUE_EVENT_CUSTOMER_UPDATE,
  QUEUE_EVENT_SERVICE_CREATE,
  QUEUE_EVENT_SERVICE_UPDATE,
} from '../config/queue.config';
import { InboxEventRepository } from '../../event-box-module/Repositories/event-box.repositories';
import { InboxEvent } from 'src/infrastructure/database/generated/prisma/client';
import { CustomerEventService } from 'src/factor-module/event-services/customer-event.service';
import { ServiceEventService } from 'src/factor-module/event-services/service-event.service';

/**
 * Bull workers applying replicated reference-table events. Same semantics as
 * the legacy bee-queue handlers: parse the stored payload JSON, run the
 * event service, then flip InboxEvent Pending -> Handled (handledAt) or
 * Error (with the error message).
 */
@Processor(QUEUE_EVENT_CUSTOMER_CREATE)
export class CustomerCreateWorker {
  constructor(
    private readonly inboxRep: InboxEventRepository,
    private readonly customerEventService: CustomerEventService,
  ) {}

  @Process(JOB_EVENT_CUSTOMER_CREATE)
  async handle(job: Job<InboxEvent>) {
    await this.run(job, (payload) => this.customerEventService.createCustomer(payload));
  }

  private async run(job: Job<InboxEvent>, handlerFn: (payload: any) => Promise<any>) {
    const { payload, id } = job.data;
    try {
      await handlerFn(JSON.parse(payload as string));
      await this.inboxRep.update({
        select: { id: true },
        where: { id },
        data: { status: 'Handled', handledAt: new Date() },
      });
    } catch (error: any) {
      console.error(error);
      await this.inboxRep.update({
        select: { id: true },
        where: { id },
        data: { status: 'Error', error: error?.message },
      });
    }
  }
}

@Processor(QUEUE_EVENT_CUSTOMER_UPDATE)
export class CustomerUpdateWorker {
  constructor(
    private readonly inboxRep: InboxEventRepository,
    private readonly customerEventService: CustomerEventService,
  ) {}

  @Process(JOB_EVENT_CUSTOMER_UPDATE)
  async handle(job: Job<InboxEvent>) {
    const { payload, id } = job.data;
    try {
      await this.customerEventService.updateCustomer(JSON.parse(payload as string));
      await this.inboxRep.update({
        select: { id: true },
        where: { id },
        data: { status: 'Handled', handledAt: new Date() },
      });
    } catch (error: any) {
      console.error(error);
      await this.inboxRep.update({
        select: { id: true },
        where: { id },
        data: { status: 'Error', error: error?.message },
      });
    }
  }
}

@Processor(QUEUE_EVENT_SERVICE_CREATE)
export class ServiceCreateWorker {
  constructor(
    private readonly inboxRep: InboxEventRepository,
    private readonly serviceEventService: ServiceEventService,
  ) {}

  @Process(JOB_EVENT_SERVICE_CREATE)
  async handle(job: Job<InboxEvent>) {
    const { payload, id } = job.data;
    try {
      await this.serviceEventService.createService(JSON.parse(payload as string));
      await this.inboxRep.update({
        select: { id: true },
        where: { id },
        data: { status: 'Handled', handledAt: new Date() },
      });
    } catch (error: any) {
      console.error(error);
      await this.inboxRep.update({
        select: { id: true },
        where: { id },
        data: { status: 'Error', error: error?.message },
      });
    }
  }
}

@Processor(QUEUE_EVENT_SERVICE_UPDATE)
export class ServiceUpdateWorker {
  constructor(
    private readonly inboxRep: InboxEventRepository,
    private readonly serviceEventService: ServiceEventService,
  ) {}

  @Process(JOB_EVENT_SERVICE_UPDATE)
  async handle(job: Job<InboxEvent>) {
    const { payload, id } = job.data;
    try {
      await this.serviceEventService.updateService(JSON.parse(payload as string));
      await this.inboxRep.update({
        select: { id: true },
        where: { id },
        data: { status: 'Handled', handledAt: new Date() },
      });
    } catch (error: any) {
      console.error(error);
      await this.inboxRep.update({
        select: { id: true },
        where: { id },
        data: { status: 'Error', error: error?.message },
      });
    }
  }
}
