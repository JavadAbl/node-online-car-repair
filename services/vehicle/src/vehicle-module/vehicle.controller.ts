import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, Req } from '@nestjs/common';
import { type FastifyRequest } from 'fastify';
import { VehicleService } from './vehicle.service';
import { CreateVehicleDto, UpdateVehicleDto } from './dto/vehicle.dto';
import { GetManyQueryDto } from '../common/dto/get-many-query.dto';
import { UserContext } from '../common/user-context';

// Route surface /Vehicles — wire contract preserved from routes/vehicle.route.ts:
// all routes return 200 (Fastify default, including POST — no explicit 201).
// Guarded by default (APP_GUARD); permission strings derive from these
// controller+handler names (vehicle.VehicleController.GetAllVehicles etc.),
// byte-identical to the legacy permission registry.
@Controller('Vehicles')
export class VehicleController {
  constructor(private readonly vehicleService: VehicleService) {}

  // Permission: vehicle.VehicleController.GetAllVehicles
  @Get()
  async GetAllVehicles(@Query() query: GetManyQueryDto) {
    return this.vehicleService.getMany(query);
  }

  // Permission: vehicle.VehicleController.GetCustomerVehicles
  @Get('CustomerVehicles')
  async GetCustomerVehicles(@Req() request: FastifyRequest & { user?: UserContext }, @Query() query: GetManyQueryDto) {
    return this.vehicleService.getManyByCustomerId(request.user!.id, query);
  }

  // Permission: vehicle.VehicleController.GetVehicleById
  @Get(':id')
  async GetVehicleById(@Param('id', ParseIntPipe) id: number) {
    return this.vehicleService.getById(id);
  }

  // Permission: vehicle.VehicleController.CreateVehicle
  @Post()
  async CreateVehicle(
    @Req() request: FastifyRequest & { user?: UserContext },
    @Body() body: CreateVehicleDto,
  ) {
    return this.vehicleService.create(request.user!.id, body);
  }

  // Permission: vehicle.VehicleController.UpdateVehicle
  @Put(':id')
  async UpdateVehicle(@Param('id', ParseIntPipe) id: number, @Body() body: UpdateVehicleDto) {
    await this.vehicleService.update(id, body);
  }

  // Permission: vehicle.VehicleController.DeleteVehicle
  @Delete(':id')
  async DeleteVehicle(@Param('id', ParseIntPipe) id: number) {
    await this.vehicleService.deleteById(id);
  }
}
