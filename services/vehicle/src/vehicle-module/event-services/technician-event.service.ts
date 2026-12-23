import { Injectable } from '@nestjs/common';
import { TechnicianReferenceRepository } from './customer-event.service';

export type CreateTechnicianEvent = {
  id: number;
  firstName: string;
  lastName: string;
  technicianNumber: string;
  mobile?: string;
  // The publisher sends its FULL Technician row; workShift/image/rating/
  // profession/createdAt/updatedAt/... exist at runtime but are dropped by
  // the destructuring in TechnicianEventService (the mirror has no such
  // columns).
};

export type UpdateTechnicianEvent = {
  id: number;
  firstName?: string;
  lastName?: string;
  technicianNumber?: string;
  mobile?: string;
};

/**
 * Applies technician replication events into the local TechnicianReference
 * mirror (legacy event-services/technician-service.ts).
 *
 * The payload is the publisher's FULL Technician row, but this mirror keeps
 * only a subset of the columns — foreign fields (workShift, image, rating,
 * profession, createdAt, updatedAt, ...) must never reach Prisma or it
 * fails with PrismaClientValidationError ("Unknown argument").
 * Destructuring picks exactly the local columns; Prisma ignores keys left
 * undefined.
 */
@Injectable()
export class TechnicianEventService {
  constructor(private readonly technicianRep: TechnicianReferenceRepository) {}

  async createTechnician(payload: CreateTechnicianEvent) {
    const { id, firstName, lastName, technicianNumber, mobile } = payload;
    return await this.technicianRep.upsert({
      where: { id },
      select: { id: true },
      create: { id, firstName, lastName, technicianNumber, mobile },
      update: { firstName, lastName, technicianNumber, mobile },
    });
  }

  async updateTechnician(payload: UpdateTechnicianEvent) {
    const { id, firstName, lastName, technicianNumber, mobile } = payload;
    await this.technicianRep.findAndCheckExistsBy({ select: { id: true }, where: { id } }, 'id', id);
    return await this.technicianRep.update({
      select: { id: true },
      where: { id },
      data: { firstName, lastName, technicianNumber, mobile },
    });
  }
}
