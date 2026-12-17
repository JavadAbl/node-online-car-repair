import { Injectable } from '@nestjs/common';
import { Repository } from '../../prisma-module/common.repository';
import { PrismaProvider } from '../../prisma-module/prisma.provider';

@Injectable()
export class InboxEventRepository extends Repository<'inboxEvent'> {
  constructor(prismaProvider: PrismaProvider) {
    super('inboxEvent', prismaProvider);
  }
}

@Injectable()
export class OutboxEventRepository extends Repository<'outboxEvent'> {
  constructor(prismaProvider: PrismaProvider) {
    super('outboxEvent', prismaProvider);
  }
}
