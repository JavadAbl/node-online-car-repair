import { Processor, Process } from '@nestjs/bull';
import { type Job } from 'bull';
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
} from '../config/queue.config';
import { InboxEventRepository } from '../../event-box-module/Repositories/event-box.repositories';
import { InboxEvent } from 'src/infrastructure/database/generated/prisma/client';
import { CustomerEventService } from 'src/vehicle-module/event-services/customer-event.service';
import { ServiceEventService } from 'src/vehicle-module/event-services/service-event.service';
import { TechnicianEventService } from 'src/vehicle-module/event-services/technician-event.service';
import { AuthService } from '../../auth-module/auth.service';

/**
 * Bull workers applying replicated events. Same semantics as the legacy
 * bee-queue handlers: parse the stored payload JSON, run the event service,
 * then flip InboxEvent Pending -> Handled (handledAt) or Error (message).
 */
function runInboxJob(
  inboxRep: InboxEventRepository,
  job: Job<InboxEvent>,
  handlerFn: (payload: any) => Promise<any>,
) {
  return (async () => {
    const { payload, id } = job.data;
    try {
      await handlerFn(JSON.parse(payload as string));
      await inboxRep.update({
        select: { id: true },
        where: { id },
        data: { status: 'Handled', handledAt: new Date() },
      });
    } catch (error: any) {
      console.error(error);
      await inboxRep.update({
        select: { id: true },
        where: { id },
        data: { status: 'Error', error: error?.message },
      });
    }
  })();
}

@Processor(QUEUE_EVENT_CUSTOMER_CREATE)
export class CustomerCreateWorker {
  constructor(
    private readonly inboxRep: InboxEventRepository,
    private readonly customerEventService: CustomerEventService,
  ) {}

  @Process(JOB_EVENT_CUSTOMER_CREATE)
  handle(job: Job<InboxEvent>) {
    return runInboxJob(this.inboxRep, job, (payload) => this.customerEventService.createCustomer(payload));
  }
}

@Processor(QUEUE_EVENT_CUSTOMER_UPDATE)
export class CustomerUpdateWorker {
  constructor(
    private readonly inboxRep: InboxEventRepository,
    private readonly customerEventService: CustomerEventService,
  ) {}

  @Process(JOB_EVENT_CUSTOMER_UPDATE)
  handle(job: Job<InboxEvent>) {
    return runInboxJob(this.inboxRep, job, (payload) => this.customerEventService.updateCustomer(payload));
  }
}

@Processor(QUEUE_EVENT_SERVICE_CREATE)
export class ServiceCreateWorker {
  constructor(
    private readonly inboxRep: InboxEventRepository,
    private readonly serviceEventService: ServiceEventService,
  ) {}

  @Process(JOB_EVENT_SERVICE_CREATE)
  handle(job: Job<InboxEvent>) {
    return runInboxJob(this.inboxRep, job, (payload) => this.serviceEventService.createService(payload));
  }
}

@Processor(QUEUE_EVENT_SERVICE_UPDATE)
export class ServiceUpdateWorker {
  constructor(
    private readonly inboxRep: InboxEventRepository,
    private readonly serviceEventService: ServiceEventService,
  ) {}

  @Process(JOB_EVENT_SERVICE_UPDATE)
  handle(job: Job<InboxEvent>) {
    return runInboxJob(this.inboxRep, job, (payload) => this.serviceEventService.updateService(payload));
  }
}

@Processor(QUEUE_EVENT_TECHNICIAN_CREATE)
export class TechnicianCreateWorker {
  constructor(
    private readonly inboxRep: InboxEventRepository,
    private readonly technicianEventService: TechnicianEventService,
  ) {}

  @Process(JOB_EVENT_TECHNICIAN_CREATE)
  handle(job: Job<InboxEvent>) {
    return runInboxJob(this.inboxRep, job, (payload) => this.technicianEventService.createTechnician(payload));
  }
}

@Processor(QUEUE_EVENT_TECHNICIAN_UPDATE)
export class TechnicianUpdateWorker {
  constructor(
    private readonly inboxRep: InboxEventRepository,
    private readonly technicianEventService: TechnicianEventService,
  ) {}

  @Process(JOB_EVENT_TECHNICIAN_UPDATE)
  handle(job: Job<InboxEvent>) {
    return runInboxJob(this.inboxRep, job, (payload) => this.technicianEventService.updateTechnician(payload));
  }
}

@Processor(QUEUE_EVENT_ROLE_PERMISSION_CREATE)
export class RolePermissionCreateWorker {
  constructor(
    private readonly inboxRep: InboxEventRepository,
    private readonly authService: AuthService,
  ) {}

  @Process(JOB_EVENT_ROLE_PERMISSION_CREATE)
  handle(job: Job<InboxEvent>) {
    return runInboxJob(this.inboxRep, job, (payload) => this.authService.createRolePermission(payload));
  }
}

@Processor(QUEUE_EVENT_ROLE_PERMISSION_DELETE)
export class RolePermissionDeleteWorker {
  constructor(
    private readonly inboxRep: InboxEventRepository,
    private readonly authService: AuthService,
  ) {}

  @Process(JOB_EVENT_ROLE_PERMISSION_DELETE)
  handle(job: Job<InboxEvent>) {
    return runInboxJob(this.inboxRep, job, (payload) => this.authService.deleteRolePermission(payload));
  }
}
