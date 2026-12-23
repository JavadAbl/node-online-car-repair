import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { buildFindManyArgs } from '@car-repair/data';
import { Repository } from '../infrastructure-modules/prisma-module/common.repository';
import { PrismaProvider } from '../infrastructure-modules/prisma-module/prisma.provider';
import { VehicleRepository } from '../vehicle-module/vehicle.service';
import { FactorRpcClient } from '../infrastructure-modules/rmq-module/factor-rpc.client';
import { CreateVehicleServiceDto, UpdateVehicleServiceDto } from './dto/vehicle-service.dto';
import { GetManyQueryDto } from '../common/dto/get-many-query.dto';
import { VehicleServiceStatus } from '../infrastructure/database/generated/prisma/enums';

@Injectable()
export class VehicleServiceRepository extends Repository<'vehicleService'> {
  constructor(prismaProvider: PrismaProvider) {
    super('vehicleService', prismaProvider);
  }
}

/** Row -> API shape mapping (legacy serviceDate ISO string + flattened names). */
function toDto(item: any) {
  return {
    ...item,
    serviceName: item.service.name,
    price: item.service.price,
    vehicleModel: item.vehicle.model,
    serviceDate: item.serviceDate.toISOString(),
    technicianName: item.technician.firstName + ' ' + item.technician.lastName,
    technicianNumber: item.technician.technicianNumber,
    service: undefined,
    vehicle: undefined,
    technician: undefined,
  };
}

const LIST_INCLUDE = {
  include: {
    service: { select: { name: true, price: true } },
    vehicle: { select: { model: true } },
    technician: true,
  },
  omit: { createdAt: true, updatedAt: true },
};

@Injectable()
export class VehicleServiceEntityService {
  constructor(
    private readonly vehicleServiceRep: VehicleServiceRepository,
    private readonly vehicleRep: VehicleRepository,
    private readonly factorRpcClient: FactorRpcClient,
  ) {}

  async getManyByCustomerId(customerId: number, query: GetManyQueryDto) {
    const predicate = buildFindManyArgs(query as any);
    const data = await this.vehicleServiceRep.findManyWithCount({
      ...predicate,
      ...LIST_INCLUDE,
      where: { ...predicate.where, vehicle: { customerId } },
    } as any);
    return { ...data, items: (data.items as any[]).map(toDto) };
  }

  async getManyByVehicleId(customerId: number, vehicleId: number, query: GetManyQueryDto) {
    await this.vehicleRep.findAndCheckExistsBy({ where: { id: vehicleId, customerId } }, 'id', vehicleId);
    const predicate = buildFindManyArgs(query as any);
    const data = await this.vehicleServiceRep.findManyWithCount({
      ...predicate,
      ...LIST_INCLUDE,
      where: { ...predicate.where, vehicleId, vehicle: { customerId } },
    } as any);
    return { ...data, items: (data.items as any[]).map(toDto) };
  }

  async getManyByTechnicianMobile(technicianMobile: string, query: GetManyQueryDto) {
    if (!technicianMobile) throw new UnauthorizedException('Technician identity is unavailable');
    const search = query.search?.trim();
    const predicate = buildFindManyArgs({ ...query, search } as any);
    const searchWhere = search
      ? {
          OR: [
            { description: { contains: search } },
            { service: { name: { contains: search } } },
            { vehicle: { model: { contains: search } } },
            { vehicle: { licensePlate: { contains: search } } },
          ],
        }
      : undefined;
    const data = await this.vehicleServiceRep.findManyWithCount({
      ...predicate,
      ...LIST_INCLUDE,
      where: {
        AND: [{ technician: { is: { mobile: technicianMobile } } }, ...(searchWhere ? [searchWhere] : [])],
      },
      orderBy: predicate.orderBy ?? { serviceDate: 'desc' },
    } as any);
    return { ...data, items: (data.items as any[]).map(toDto) };
  }

  getById(id: number) {
    return this.vehicleServiceRep.findUnique({ where: { id } });
  }

  async create(payload: CreateVehicleServiceDto) {
    const { vehicleId, serviceId } = payload;
    const vehicle = await this.vehicleRep.findAndCheckExistsBy(
      { where: { id: vehicleId } },
      'vehicleId',
      vehicleId,
    );

    // Ask factor to create the invoice (legacy: rmqRpcClient.request(
    // factor.api-rpc, x-rpc-key factor.create, 10s timeout)).
    const factorRes = await this.factorRpcClient.requestFactorCreate({
      customerId: vehicle!.customerId,
      items: [{ quantity: 1, serviceId }],
    });
    if (!factorRes.success) throw new Error(factorRes.error);
    const factor = factorRes.result;

    return this.vehicleServiceRep.create({ data: { ...payload, factorId: factor.id } as any });
  }

  async update(id: number, payload: UpdateVehicleServiceDto) {
    await this.vehicleServiceRep.findAndCheckExistsBy({ where: { id }, select: { id: true } }, 'id', id);
    return this.vehicleServiceRep.update({ where: { id }, data: payload as any });
  }

  async updateTechnicianStatus(id: number, technicianMobile: string, status: VehicleServiceStatus) {
    if (!technicianMobile) throw new UnauthorizedException('Technician identity is unavailable');
    const job = await this.vehicleServiceRep.findFirst({
      where: { id, technician: { is: { mobile: technicianMobile } } },
      select: { id: true, status: true },
    });
    if (!job) throw new NotFoundException(`Vehicle service with id ${id} not found`);

    const nextStatus =
      job.status === VehicleServiceStatus.Pending
        ? VehicleServiceStatus.InWork
        : job.status === VehicleServiceStatus.InWork
          ? VehicleServiceStatus.Done
          : null;
    if (status !== nextStatus) {
      throw new BadRequestException(
        `Vehicle service status can only advance to ${nextStatus ?? 'no further status'}`,
      );
    }

    const result = await this.vehicleServiceRep.updateMany({
      where: { id, technician: { is: { mobile: technicianMobile } }, status: job.status },
      data: { status },
    });
    if (result.count !== 1) {
      throw new ConflictException('Vehicle service status changed; refresh and try again');
    }

    const updated = await this.vehicleServiceRep.findFirst({
      where: { id, technician: { is: { mobile: technicianMobile } } },
      ...LIST_INCLUDE,
    } as any);
    if (!updated) throw new NotFoundException(`Vehicle service with id ${id} not found`);
    return toDto(updated);
  }

  async deleteById(id: number) {
    await this.vehicleServiceRep.findAndCheckExistsBy({ where: { id }, select: { id: true } }, 'id', id);
    await this.vehicleServiceRep.remove({ where: { id } });
  }
}
