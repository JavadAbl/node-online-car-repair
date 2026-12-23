import { BadRequestException, Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { CreateTechnicianDto } from '../dto/request/create-technician.dto';
import { UpdateTechnicianDto } from '../dto/request/update-technician.dto';
import { TechnicianDto } from '../dto/response/technician.dto';
import type { GetManyQueryType } from 'src/common/dto/reqest/get-many-query';
import { TechnicianRepository } from '../repository/technician.repository';
import { buildFindManyArgs } from '@car-repair/data';
import { plainToInstance } from 'class-transformer';
import { RabbitMQPublisher } from 'src/infrastructure-modules/rmq-module/rmq-publisher.service';
import {
  RMQ_P_RK_TECHNICIAN_CREATE,
  RMQ_P_RK_TECHNICIAN_USER_CREATE,
  RMQ_P_RK_TECHNICIAN_UPDATE,
} from 'src/infrastructure-modules/rmq-module/config/rmq.config';
import { GetManyReply } from 'src/common/dto/response/get-many-reply';

@Injectable()
export class TechnicianService implements OnApplicationBootstrap {
  constructor(
    private readonly technicianRep: TechnicianRepository,
    private readonly rmqPublisher: RabbitMQPublisher,
  ) {}

  async onApplicationBootstrap() {
    // Replay the current roster through the idempotent vehicle reference
    // upsert. This also backfills additive mirror fields for existing rows.
    const { items } = await this.technicianRep.findMany({
      select: {
        id: true,
        firstName: true,
        lastName: true,
        technicianNumber: true,
        mobile: true,
      },
    });
    for (const technician of items) {
      await this.rmqPublisher.publish(RMQ_P_RK_TECHNICIAN_CREATE, technician);
    }
  }

  async create(payload: CreateTechnicianDto): Promise<TechnicianDto> {
    const normalizedPayload = { ...payload, mobile: payload.mobile.trim() };
    if (!normalizedPayload.mobile) throw new BadRequestException('Mobile is required');
    const { technicianNumber } = payload;
    await this.technicianRep.checkDuplicateBy(
      { where: { technicianNumber } },
      'technicianNumber',
      technicianNumber,
    );
    const technician = await this.technicianRep.create({ data: normalizedPayload });
    await this.rmqPublisher.publish(RMQ_P_RK_TECHNICIAN_CREATE, technician);
    await this.rmqPublisher.publish(RMQ_P_RK_TECHNICIAN_USER_CREATE, { mobile: normalizedPayload.mobile });
    return plainToInstance(TechnicianDto, technician);
  }

  async findMany(query: GetManyQueryType<'Technician'>): Promise<GetManyReply<TechnicianDto>> {
    const predicate = buildFindManyArgs(query, { searchableFields: ['firstName', 'lastName'] });
    const technicians = await this.technicianRep.findMany(predicate);
    const items = plainToInstance(TechnicianDto, technicians.items);
    return { items, totalCount: technicians.totalCount };
  }

  async getById(id: number): Promise<TechnicianDto> {
    const technician = await this.technicianRep.findAndCheckExistsBy({ where: { id } }, 'id', id);
    return plainToInstance(TechnicianDto, technician);
  }

  async update(id: number, payload: UpdateTechnicianDto): Promise<TechnicianDto> {
    await this.technicianRep.findAndCheckExistsBy({ where: { id } }, 'id', id);
    const updatedTechnician = await this.technicianRep.update({ where: { id }, data: payload });
    await this.rmqPublisher.publish(RMQ_P_RK_TECHNICIAN_UPDATE, updatedTechnician);
    return plainToInstance(TechnicianDto, updatedTechnician);
  }

  async remove(id: number): Promise<void> {
    await this.technicianRep.findAndCheckExistsBy({ where: { id } }, 'id', id);
    await this.technicianRep.remove({ where: { id } });
  }

  async setTechnicianImageSrc(id: number, src: string) {
    await this.technicianRep.update({ where: { id }, data: { image: src } });
  }
}
