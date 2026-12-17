import { Injectable } from '@nestjs/common';
import { TechnicianReferenceRepository } from './customer-event.service';

export type CreateTechnicianEvent = {
  id: number;
  firstName: string;
  lastName: string;
  technicianNumber: string;
};

export type UpdateTechnicianEvent = {
  id: number;
  firstName?: string;
  lastName?: string;
  technicianNumber?: string;
};

/**
 * Applies technician replication events into the local TechnicianReference
 * mirror (legacy event-services/technician-service.ts).
 */
@Injectable()
export class TechnicianEventService {
  constructor(private readonly technicianRep: TechnicianReferenceRepository) {}

  async createTechnician(payload: CreateTechnicianEvent) {
    const { id } = payload;
    await this.technicianRep.checkDuplicateBy({ select: { id: true }, where: { id } }, 'id', id);
    return await this.technicianRep.create({ select: { id: true }, data: payload });
  }

  async updateTechnician(payload: UpdateTechnicianEvent) {
    const { id, ...body } = payload;
    await this.technicianRep.findAndCheckExistsBy({ select: { id: true }, where: { id } }, 'id', id);
    return await this.technicianRep.update({ select: { id: true }, where: { id }, data: body });
  }
}
