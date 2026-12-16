export interface GetManyCriteria {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  search?: string;
}

export interface BuildFindManyOptions {
  searchableFields?: string[];
}

export interface FindManyArgs {
  skip: number;
  take: number;
  orderBy?: Record<string, "asc" | "desc">;
  where?: { OR?: Record<string, { contains: string; mode?: "insensitive" }>[] };
}

/**
 * Builds Prisma findMany arguments from standard pagination/sort/search criteria.
 *
 * The result is structurally typed (not tied to a generated Prisma client), so
 * it can be passed straight to `prisma.<model>.findMany(...)` in any service.
 * The generic `TArgs` lets callers keep their Prisma-generated args type.
 */
export function buildFindManyArgs<TArgs extends FindManyArgs = FindManyArgs>(
  criteria: GetManyCriteria,
  options?: BuildFindManyOptions,
): TArgs {
  // Default page is 1 (first page)
  const { page = 1, pageSize = 10, sortBy, sortOrder = "asc", search } = criteria;

  // Guard against a zero or negative page value – treat it as the first page
  const safePage = Math.max(page, 1);

  const args: FindManyArgs = {
    skip: (safePage - 1) * pageSize,
    take: Math.min(pageSize, 100),
  };

  if (sortBy) {
    args.orderBy = { [sortBy]: sortOrder };
  }

  const whereClause: NonNullable<FindManyArgs["where"]> = {};

  if (search && options?.searchableFields?.length) {
    whereClause.OR = options.searchableFields.map((field) => ({
      [field]: { contains: search, mode: "insensitive" },
    }));
  }

  if (Object.keys(whereClause).length > 0) {
    args.where = whereClause;
  }

  return args as TArgs;
}
