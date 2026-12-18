import { Module } from '@nestjs/common';
import { FactorController } from './factor.controller';
import {
  CustomerReferenceRepository,
  FactorRepository,
  FactorService,
  ServiceReferenceRepository,
} from './factor.service';
import { PaymentController } from './payment-module/payment.controller';
import { PaymentService } from './payment-module/payment.service';
import { CustomerEventService } from './event-services/customer-event.service';
import { ServiceEventService } from './event-services/service-event.service';
import { HealthController } from './health.controller';

@Module({
  controllers: [FactorController, PaymentController, HealthController],
  providers: [
    FactorRepository,
    CustomerReferenceRepository,
    ServiceReferenceRepository,
    FactorService,
    PaymentService,
    CustomerEventService,
    ServiceEventService,
  ],
  // CustomerEventService/ServiceEventService are exported for the
  // QueueModule event-box workers (see queue-module/queue.module.ts).
  exports: [FactorService, CustomerEventService, ServiceEventService],
})
export class FactorModule {}
