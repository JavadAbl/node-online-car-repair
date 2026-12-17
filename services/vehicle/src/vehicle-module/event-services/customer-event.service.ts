import { Injectable } from '@nestjs/common';
import { Repository } from '../../infrastructure-modules/prisma-module/common.repository';
import { PrismaProvider } from '../../infrastructure-modules/prisma-module/prisma.provider';

export type CreateCustomerEvent = {
  id: number;
  firstName?: string | null;
  lastName?: string | null;
  nationalCode?: string | null;
  mobile: string;
  email?: string | null;
};

export type UpdateCustomerEvent = {
  id: number;
  firstName?: string;
  lastName?: string;
  nationalCode?: string;
  mobile?: string;
  email?: string;
};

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
export class TechnicianReferenceRepository extends Repository<'technicianReference'> {
  constructor(prismaProvider: PrismaProvider) {
    super('technicianReference', prismaProvider);
  }
}

/**
 * Applies customer replication events from the customer service into the
 * local CustomerReference mirror (legacy event-services/customer-service.ts).
 */
@Injectable()
export class CustomerEventService {
  constructor(private readonly customerRep: CustomerReferenceRepository) {}

  async createCustomer(payload: CreateCustomerEvent) {
    const { id } = payload;
    await this.customerRep.checkDuplicateBy({ select: { id: true }, where: { id } }, 'id', id);
    return await this.customerRep.create({ select: { id: true }, data: payload });
  }

  async updateCustomer(payload: UpdateCustomerEvent) {
    const { id, ...body } = payload;
    await this.customerRep.findAndCheckExistsBy({ select: { id: true }, where: { id } }, 'id', id);
    return await this.customerRep.update({ select: { id: true }, where: { id }, data: body });
  }
}
