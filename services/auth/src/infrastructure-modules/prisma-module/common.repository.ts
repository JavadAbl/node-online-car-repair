import { Prisma, PrismaClient } from 'src/infrastructure/database/generated/prisma/client';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaProvider } from './prisma.provider';

export class Repository<TModel extends keyof PrismaClient> {
  constructor(
    private readonly model: TModel,
    private readonly prismaProvider: PrismaProvider,
  ) {}

  private get entityName(): string {
    return String(this.model);
  }

  // --- READ ---

  async findMany<TArgs extends Prisma.Args<PrismaClient[TModel], 'findMany'>>(
    args?: TArgs,
  ): Promise<Prisma.Result<PrismaClient[TModel], TArgs, 'findMany'>> {
    return await (this.prismaProvider[this.model] as any).findMany(args);
  }

  /**
   * Paged findMany that also returns the total row count — the shape the
   * legacy factor common-repository's findMany returned ({ items,
   * totalCount }). Kept as a separate method so both shapes are available:
   * the /factors HTTP route responds with this wrapper (legacy contract).
   */
  async findManyWithCount<TArgs extends Prisma.Args<PrismaClient[TModel], 'findMany'>>(
    args?: TArgs,
  ): Promise<{
    items: Prisma.Result<PrismaClient[TModel], TArgs, 'findMany'>;
    totalCount: number;
  }> {
    const [items, totalCount] = await Promise.all([
      (this.prismaProvider[this.model] as any).findMany(args),
      (this.prismaProvider[this.model] as any).count({ where: args?.where }),
    ]);
    return { totalCount, items };
  }

  async findUnique<TArgs extends Prisma.Args<PrismaClient[TModel], 'findUnique'>>(
    args: TArgs,
  ): Promise<Prisma.Result<PrismaClient[TModel], TArgs, 'findUnique'> | null> {
    return await (this.prismaProvider[this.model] as any).findUnique(args);
  }

  async findFirst<TArgs extends Prisma.Args<PrismaClient[TModel], 'findFirst'>>(
    args: TArgs,
  ): Promise<Prisma.Result<PrismaClient[TModel], TArgs, 'findFirst'> | null> {
    return await (this.prismaProvider[this.model] as any).findFirst(args);
  }

  async findBy<TArgs extends Prisma.Args<PrismaClient[TModel], 'findFirst'>>(
    args: TArgs,
  ): Promise<Prisma.Result<PrismaClient[TModel], TArgs, 'findFirst'> | null> {
    return await this.findFirst(args);
  }

  async findAndCheckExistsBy<TArgs extends Prisma.Args<PrismaClient[TModel], 'findFirst'>>(
    args: TArgs,
    fieldName: string,
    value: any,
  ): Promise<Prisma.Result<PrismaClient[TModel], TArgs, 'findFirst'>> {
    const entity = await (this.prismaProvider[this.model] as any).findFirst(args);
    if (!entity) throw new NotFoundException(`${this.entityName} ${fieldName} with value ${value} not found`);
    return entity;
  }

  async checkDuplicateBy<TArgs extends Prisma.Args<PrismaClient[TModel], 'findFirst'>>(
    args: TArgs,
    fieldName: string,
    value: any,
  ): Promise<void> {
    const entity = await (this.prismaProvider[this.model] as any).findFirst(args);
    if (entity)
      throw new ConflictException(`${this.entityName} ${fieldName} with value ${value} already exists`);
  }

  // --- WRITE ---

  async create<TArgs extends Prisma.Args<PrismaClient[TModel], 'create'>>(
    args: TArgs,
  ): Promise<Prisma.Result<PrismaClient[TModel], TArgs, 'create'>> {
    return await (this.prismaProvider[this.model] as any).create(args);
  }

  async update<TArgs extends Prisma.Args<PrismaClient[TModel], 'update'>>(
    args: TArgs,
  ): Promise<Prisma.Result<PrismaClient[TModel], TArgs, 'update'>> {
    return await (this.prismaProvider[this.model] as any).update(args);
  }

  async updateMany<TArgs extends Prisma.Args<PrismaClient[TModel], 'updateMany'>>(
    args: TArgs,
  ): Promise<Prisma.Result<PrismaClient[TModel], TArgs, 'updateMany'>> {
    return await (this.prismaProvider[this.model] as any).updateMany(args);
  }

  async upsert<TArgs extends Prisma.Args<PrismaClient[TModel], 'upsert'>>(
    args: TArgs,
  ): Promise<Prisma.Result<PrismaClient[TModel], TArgs, 'upsert'>> {
    return await (this.prismaProvider[this.model] as any).upsert(args);
  }

  // 'delete' is a reserved keyword in JS/TS, so we use 'remove' or 'deleteOne'
  async remove<TArgs extends Prisma.Args<PrismaClient[TModel], 'delete'>>(
    args: TArgs,
  ): Promise<Prisma.Result<PrismaClient[TModel], TArgs, 'delete'>> {
    return await (this.prismaProvider[this.model] as any).delete(args);
  }

  /** Bulk delete (legacy repositories exposed prisma.deleteMany directly). */
  async deleteMany<TArgs extends Prisma.Args<PrismaClient[TModel], 'deleteMany'>>(
    args: TArgs,
  ): Promise<Prisma.Result<PrismaClient[TModel], TArgs, 'deleteMany'>> {
    return await (this.prismaProvider[this.model] as any).deleteMany(args);
  }
}
