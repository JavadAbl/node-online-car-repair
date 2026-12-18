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
  city?: string | null;
  address?: string | null;
  // The publisher sends its FULL Customer row; createdAt/updatedAt/... exist
  // at runtime but are not declared — they are dropped by the destructuring
  // in CustomerEventService (the mirror has no such columns).
};

export type UpdateCustomerEvent = {
  id: number;
  firstName?: string;
  lastName?: string;
  nationalCode?: string;
  mobile?: string;
  email?: string;
  city?: string;
  address?: string;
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
 *
 * The payload is the publisher's FULL Customer row, but this mirror keeps
 * only a subset of the columns — foreign fields (nationalCode, createdAt,
 * updatedAt, ...) must never reach Prisma or it fails with
 * PrismaClientValidationError ("Unknown argument"). Destructuring picks
 * exactly the local columns; Prisma ignores keys left undefined.
 */
@Injectable()
export class CustomerEventService {
  constructor(private readonly customerRep: CustomerReferenceRepository) {}

  async createCustomer(payload: CreateCustomerEvent) {
    const { id, firstName, lastName, email, mobile, city, address } = payload;
    await this.customerRep.checkDuplicateBy({ select: { id: true }, where: { id } }, 'id', id);
    return await this.customerRep.create({
      select: { id: true },
      data: { id, firstName, lastName, email, mobile, city, address },
    });
  }

  async updateCustomer(payload: UpdateCustomerEvent) {
    const { id, firstName, lastName, email, mobile, city, address } = payload;
    await this.customerRep.findAndCheckExistsBy({ select: { id: true }, where: { id } }, 'id', id);
    return await this.customerRep.update({
      select: { id: true },
      where: { id },
      data: { firstName, lastName, email, mobile, city, address },
    });
  }
}
