import { Module } from '@nestjs/common';
import { VehicleController } from './vehicle.controller';
import { VehicleService, VehicleRepository } from './vehicle.service';
import {
  CustomerEventService,
  CustomerReferenceRepository,
  ServiceReferenceRepository,
  TechnicianReferenceRepository,
} from './event-services/customer-event.service';
import { ServiceEventService } from './event-services/service-event.service';
import { TechnicianEventService } from './event-services/technician-event.service';
import { HealthController } from './health.controller';

@Module({
  controllers: [VehicleController, HealthController],
  providers: [
    VehicleRepository,
    CustomerReferenceRepository,
    ServiceReferenceRepository,
    TechnicianReferenceRepository,
    VehicleService,
    CustomerEventService,
    ServiceEventService,
    TechnicianEventService,
  ],
  exports: [VehicleRepository, CustomerReferenceRepository, ServiceReferenceRepository, TechnicianReferenceRepository],
})
export class VehicleModule {}
