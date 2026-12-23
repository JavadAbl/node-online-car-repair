import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, Req } from '@nestjs/common';
import { type FastifyRequest } from 'fastify';
import { VehicleServiceEntityService } from './vehicle-service-entity.service';
import {
  CreateVehicleServiceDto,
  UpdateTechnicianVehicleServiceStatusDto,
  UpdateVehicleServiceDto,
} from './dto/vehicle-service.dto';
import { GetManyQueryDto } from '../common/dto/get-many-query.dto';
import { type UserContext } from '../common/user-context';

// Route surface /VehicleServices — wire contract preserved from
// routes/vehicle-service.route.ts: all routes return 200 (Fastify default,
// including POST — no explicit 201). Guarded by default (APP_GUARD);
// permission strings derive from these controller+handler names
// (vehicle.VehicleServiceController.*), byte-identical to the legacy registry.
@Controller('VehicleServices')
export class VehicleServiceController {
  constructor(private readonly vehicleServiceEntityService: VehicleServiceEntityService) {}

  // Permission: vehicle.VehicleServiceController.GetAllVehicleServices
  @Get()
  async GetAllVehicleServices(
    @Req() request: FastifyRequest & { user?: UserContext },
    @Query() query: GetManyQueryDto,
  ) {
    return this.vehicleServiceEntityService.getManyByCustomerId(request.user!.id, query);
  }

  // Permission: vehicle.VehicleServiceController.GetVehicleServicesByVehicleId
  @Get('Vehicle/:id')
  async GetVehicleServicesByVehicleId(
    @Req() request: FastifyRequest & { user?: UserContext },
    @Param('id', ParseIntPipe) id: number,
    @Query() query: GetManyQueryDto,
  ) {
    return this.vehicleServiceEntityService.getManyByVehicleId(request.user!.id, id, query);
  }

  // Permission: vehicle.VehicleServiceController.GetTechnicianVehicleServices
  @Get('Technician')
  async GetTechnicianVehicleServices(
    @Req() request: FastifyRequest & { user?: UserContext },
    @Query() query: GetManyQueryDto,
  ) {
    return this.vehicleServiceEntityService.getManyByTechnicianMobile(request.user!.mobile, query);
  }

  // Permission: vehicle.VehicleServiceController.GetVehicleServiceById
  @Get(':id')
  async GetVehicleServiceById(@Param('id', ParseIntPipe) id: number) {
    return this.vehicleServiceEntityService.getById(id);
  }

  // Permission: vehicle.VehicleServiceController.UpdateTechnicianVehicleServiceStatus
  @Put(':id/TechnicianStatus')
  async UpdateTechnicianVehicleServiceStatus(
    @Req() request: FastifyRequest & { user?: UserContext },
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateTechnicianVehicleServiceStatusDto,
  ) {
    return this.vehicleServiceEntityService.updateTechnicianStatus(id, request.user!.mobile, body.status);
  }

  // Permission: vehicle.VehicleServiceController.CreateVehicleService
  @Post()
  async CreateVehicleService(@Body() body: CreateVehicleServiceDto) {
    return this.vehicleServiceEntityService.create(body);
  }

  // Permission: vehicle.VehicleServiceController.UpdateVehicleService
  @Put(':id')
  async UpdateVehicleService(@Param('id', ParseIntPipe) id: number, @Body() body: UpdateVehicleServiceDto) {
    return this.vehicleServiceEntityService.update(id, body);
  }

  // Permission: vehicle.VehicleServiceController.DeleteVehicleService
  @Delete(':id')
  async DeleteVehicleService(@Param('id', ParseIntPipe) id: number) {
    await this.vehicleServiceEntityService.deleteById(id);
  }
}
