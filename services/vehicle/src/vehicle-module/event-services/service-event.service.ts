import { Injectable } from '@nestjs/common';
import { ServiceReferenceRepository } from './customer-event.service';

export type CreateServiceEvent = {
  id: number;
  name: string;
  price: number;
  discountPercent: number;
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
 */
@Injectable()
export class ServiceEventService {
  constructor(private readonly serviceRep: ServiceReferenceRepository) {}

  async createService(payload: CreateServiceEvent) {
    const { id } = payload;
    await this.serviceRep.checkDuplicateBy({ select: { id: true }, where: { id } }, 'id', id);
    return await this.serviceRep.create({ select: { id: true }, data: payload });
  }

  async updateService(payload: UpdateServiceEvent) {
    const { id, ...body } = payload;
    await this.serviceRep.findAndCheckExistsBy({ select: { id: true }, where: { id } }, 'id', id);
    return await this.serviceRep.update({ select: { id: true }, where: { id }, data: body });
  }
}
