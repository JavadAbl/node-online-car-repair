import { Injectable } from '@nestjs/common';
import { buildFindManyArgs } from '@car-repair/data';
import { Repository } from '../infrastructure-modules/prisma-module/common.repository';
import { PrismaProvider } from '../infrastructure-modules/prisma-module/prisma.provider';
import { CreateVehicleDto, UpdateVehicleDto } from './dto/vehicle.dto';
import { GetManyQueryDto } from '../common/dto/get-many-query.dto';
import { CustomerReferenceRepository } from './event-services/customer-event.service';

@Injectable()
export class VehicleRepository extends Repository<'vehicle'> {
  constructor(prismaProvider: PrismaProvider) {
    super('vehicle', prismaProvider);
  }
}

@Injectable()
export class VehicleService {
  constructor(
    private readonly vehicleRep: VehicleRepository,
    private readonly customerRep: CustomerReferenceRepository,
  ) {}

  // GetManyReply wrapper { items, totalCount } — the legacy HTTP shape.
  async getMany(query: GetManyQueryDto) {
    const predicate = buildFindManyArgs(query as any, {
      searchableFields: ['vin', 'make', 'model', 'year'],
    });
    return this.vehicleRep.findManyWithCount(predicate);
  }

  async getManyByCustomerId(customerId: number, query: GetManyQueryDto) {
    await this.customerRep.findAndCheckExistsBy({ where: { id: customerId } }, 'id', customerId);
    const predicate = buildFindManyArgs(query as any, {
      searchableFields: ['vin', 'make', 'model', 'year'],
    });
    return this.vehicleRep.findManyWithCount({
      ...predicate,
      where: { ...predicate.where, customerId },
    });
  }

  getById(id: number) {
    return this.vehicleRep.findUnique({ where: { id } });
  }

  async create(customerId: number, payload: CreateVehicleDto) {
    const { vin } = payload;
    await this.vehicleRep.checkDuplicateBy({ where: { vin } }, 'vin', vin);
    return this.vehicleRep.create({ data: { ...payload, customerId } as any });
  }

  async update(id: number, payload: UpdateVehicleDto) {
    await this.vehicleRep.findAndCheckExistsBy({ where: { id }, select: { id: true } }, 'id', id);
    await this.vehicleRep.update({ where: { id }, data: payload as any });
  }

  async deleteById(id: number) {
    await this.vehicleRep.findAndCheckExistsBy({ where: { id }, select: { id: true } }, 'id', id);
    await this.vehicleRep.remove({ where: { id } });
  }
}
