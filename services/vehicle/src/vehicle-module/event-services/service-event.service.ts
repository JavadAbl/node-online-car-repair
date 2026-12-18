import { Injectable } from '@nestjs/common';
import { ServiceReferenceRepository } from './customer-event.service';

export type CreateServiceEvent = {
  id: number;
  name: string;
  price: number;
  discountPercent: number;
  // The publisher sends its FULL Service row; description/createdAt/
  // updatedAt/... exist at runtime but are dropped by the destructuring in
  // ServiceEventService (the mirror has no such columns).
};

export type UpdateServiceEvent = {
  id: number;
  name?: string;
  price?: number;
  discountPercent?: number;
};

/**
 * Applies service (product) replication events into the local
 * ServiceReference mirror (legacy event-services/service-entity-service.ts).
 *
 * The payload is the publisher's FULL Service row, but this mirror keeps
 * only a subset of the columns — foreign fields (description, createdAt,
 * updatedAt, ...) must never reach Prisma or it fails with
 * PrismaClientValidationError ("Unknown argument"). Destructuring picks
 * exactly the local columns; Prisma ignores keys left undefined.
 */
@Injectable()
export class ServiceEventService {
  constructor(private readonly serviceRep: ServiceReferenceRepository) {}

  async createService(payload: CreateServiceEvent) {
    const { id, name, price, discountPercent } = payload;
    await this.serviceRep.checkDuplicateBy({ select: { id: true }, where: { id } }, 'id', id);
    return await this.serviceRep.create({
      select: { id: true },
      data: { id, name, price, discountPercent },
    });
  }

  async updateService(payload: UpdateServiceEvent) {
    const { id, name, price, discountPercent } = payload;
    await this.serviceRep.findAndCheckExistsBy({ select: { id: true }, where: { id } }, 'id', id);
    return await this.serviceRep.update({
      select: { id: true },
      where: { id },
      data: { name, price, discountPercent },
    });
  }
}
