import { Prisma } from 'src/generated/prisma/client';
import { GetManyQueryType } from '../contract/query/get-many-query';
import { buildFindManyArgs as buildFindManyArgsBase } from '@car-repair/data';

/**
 * Builds Prisma findMany arguments based on query criteria.
 * Shared pagination/search logic lives in @car-repair/data; this wrapper
 * preserves the Prisma-typed signature used throughout the service.
 */
export function buildFindManyArgs<T extends keyof Prisma.TypeMap['model']>(
  criteria: GetManyQueryType<T>,
  options?: { searchableFields?: (keyof Prisma.TypeMap['model'][T]['fields'])[] },
): Prisma.TypeMap['model'][T]['operations']['findMany']['args'] {
  return buildFindManyArgsBase(
    {
      page: criteria.page,
      pageSize: criteria.pageSize,
      sortBy: criteria.sortBy as string | undefined,
      sortOrder: criteria.sortOrder,
      search: criteria.search,
    },
    { searchableFields: options?.searchableFields as string[] | undefined },
  ) as Prisma.TypeMap['model'][T]['operations']['findMany']['args'];
}
