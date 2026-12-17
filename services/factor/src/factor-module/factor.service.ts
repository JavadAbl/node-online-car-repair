import { Injectable } from '@nestjs/common';
import { StatusCodes } from 'http-status-codes';
import { AppError, NotFoundError } from '@car-repair/common';
import { buildFindManyArgs } from '@car-repair/data';
import { Repository } from '../infrastructure-modules/prisma-module/common.repository';
import { PrismaProvider } from '../infrastructure-modules/prisma-module/prisma.provider';
import {
  CreateFactorDto,
  CreateFactorItemDto,
} from './dto/create-factor.dto';
import { UpdateFactorDto, UpdateFactorItemDto } from './dto/update-factor.dto';
import { generateFactorNumber, percentOf } from './factor.utils';

export type FactorGetManyQuery = {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  search?: string;
};

@Injectable()
export class FactorRepository extends Repository<'factor'> {
  constructor(prismaProvider: PrismaProvider) {
    super('factor', prismaProvider);
  }
}

@Injectable()
export class CustomerReferenceRepository extends Repository<'customerReference'> {
  constructor(prismaProvider: PrismaProvider) {
    super('customerReference', prismaProvider);
  }
}

@Injectable()
export class ServiceReferenceRepository extends Repository<'serviceReference'> {
  constructor(prismaProvider: PrismaProvider) {
    super('serviceReference', prismaProvider);
  }
}

@Injectable()
export class FactorService {
  constructor(
    private readonly factorRep: FactorRepository,
    private readonly customerRep: CustomerReferenceRepository,
    private readonly serviceRep: ServiceReferenceRepository,
    private readonly prismaProvider: PrismaProvider,
  ) {}

  // Returns the paged result wrapper — the legacy common-repository's
  // findMany returned { items, totalCount } and the HTTP route responded
  // with exactly that JSON shape. Preserved byte-identical.
  getMany(query: FactorGetManyQuery) {
    const predicate = buildFindManyArgs(query as any, { searchableFields: ['factorNumber'] });
    return this.factorRep.findManyWithCount(predicate);
  }

  async getById(id: number) {
    const factor = await this.factorRep.findUnique({
      where: { id },
      include: { items: { omit: { factorId: true }, include: { service: { select: { name: true } } } } },
    });
    if (!factor) throw new NotFoundError('Factor', 'id', id);
    return factor;
  }

  async create(payload: CreateFactorDto) {
    const { customerId, items, description } = payload;

    await this.customerRep.findAndCheckExistsBy({ where: { id: customerId } }, 'id', customerId);
    // Extract service IDs and validate
    const serviceIds = items.map((item) => item.serviceId);
    const serviceMap = await this.validateAndMapServices(serviceIds);

    // Calculate items and total price
    const {
      itemsData: factorItemsData,
      totalPrice: factorTotalPrice,
      totalDiscount,
    } = this.calculateFactorItems(items, serviceMap);

    // Create Factor and Items in a single transaction
    return this.factorRep.create({
      data: {
        factorNumber: generateFactorNumber(),
        customerId,
        totalDiscount,
        description,
        totalPrice: factorTotalPrice,
        items: { createMany: { data: factorItemsData } },
      },
    });
  }

  async update(id: number, payload: UpdateFactorDto) {
    const { customerId, items, description } = payload;

    // Check if factor exists
    const existingFactor = await this.factorRep.findUnique({ where: { id }, include: { items: true } });

    if (!existingFactor) throw new NotFoundError('Factor', 'id', id);

    // If items are being updated, process them
    if (items && items.length > 0) {
      // Extract service IDs and validate
      const serviceIds = items.map((item) => item.serviceId).filter((sid) => sid !== undefined);
      const serviceMap = await this.validateAndMapServices(serviceIds);

      // Calculate new items and total price
      const { itemsData: factorItemsData, totalPrice: factorTotalPrice } = this.calculateFactorItems(
        items,
        serviceMap,
      );

      // Update factor with new items in a transaction
      return this.prismaProvider.$transaction(async (tx) => {
        // Delete all existing items
        await tx.factorItem.deleteMany({ where: { factorId: id } });

        // Update the factor and create new items
        return tx.factor.update({
          where: { id },
          data: {
            customerId: customerId ?? existingFactor.customerId,
            description: description ?? existingFactor.description,
            totalPrice: factorTotalPrice,
            items: { createMany: { data: factorItemsData } },
          },
          include: { items: true },
        });
      });
    }

    // If no items provided, just update basic factor info
    const updateData: any = {};
    if (customerId !== undefined) updateData.customerId = customerId;
    if (description !== undefined) updateData.description = description;

    return this.factorRep.update({
      where: { id },
      data: updateData,
      include: { items: true },
    });
  }

  async deleteById(id: number) {
    const factor = await this.factorRep.findUnique({ where: { id }, select: { id: true } });
    if (!factor) throw new NotFoundError('Factor', 'id', id);
    await this.factorRep.remove({ where: { id } });
  }

  // Shared helper functions ----------------------------------------------
  private async validateAndMapServices(serviceIds: number[]) {
    const services = await this.serviceRep.findMany({ where: { id: { in: serviceIds } } });

    if (services.length !== serviceIds.length) {
      // Find missing service IDs
      const foundIds = new Set(services.map((s: any) => s.id));
      const missingIds = serviceIds.filter((id) => !foundIds.has(id));
      throw new AppError(`Services with IDs ${missingIds.join(', ')} not found`, StatusCodes.NOT_FOUND);
    }

    return new Map<number, any>((services as any[]).map((s) => [s.id, s]));
  }

  private calculateFactorItems(
    items: Array<CreateFactorItemDto | UpdateFactorItemDto>,
    serviceMap: Map<number, any>,
  ): { itemsData: any[]; totalPrice: number; totalDiscount: number } {
    let factorTotalPrice = 0;
    let factorTotalDiscount = 0;

    const itemsData = items.map((item) => {
      const serviceId = item.serviceId as number;
      const service = serviceMap.get(serviceId);

      if (!service) throw new NotFoundError('Service', 'id', serviceId);

      const itemTotalPrice = service.price * (item.quantity ?? 1);
      const itemTotalDiscount = percentOf(service.price, service.discountPercent) * (item.quantity ?? 1);
      factorTotalPrice += itemTotalPrice;
      factorTotalDiscount += itemTotalDiscount;

      return {
        quantity: item.quantity ?? 1,
        description: item.description,
        serviceId,
        unitPrice: service.price,
        totalPrice: itemTotalPrice,
      };
    });

    return { itemsData, totalPrice: factorTotalPrice, totalDiscount: factorTotalDiscount };
  }
}
