import { Module } from '@nestjs/common';
import { VehicleServiceController } from './vehicle-service.controller';
import { VehicleServiceEntityService, VehicleServiceRepository } from './vehicle-service-entity.service';
import { VehicleModule } from '../vehicle-module/vehicle.module';

@Module({
  imports: [VehicleModule],
  controllers: [VehicleServiceController],
  providers: [VehicleServiceRepository, VehicleServiceEntityService],
})
export class VehicleServiceModule {}
