import { IsOptional, IsIn, IsString } from "class-validator";
import { Type } from "class-transformer";

export class GetManyQuery {
  @IsOptional()
  @Type(() => Number)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  pageSize?: number = 10;

  @IsOptional()
  @IsString()
  sortBy?: string;

  @IsOptional()
  @IsIn(["asc", "desc"])
  sortOrder?: "asc" | "desc" = "asc";

  @IsOptional()
  @IsString()
  search?: string;
}

/**
 * Structural version of GetManyQuery used by services to type Prisma criteria.
 * The generic `TModel` is the caller's Prisma model key; `TFields` its field
 * names. Kept framework-free so it does not depend on a generated Prisma client.
 */
export type GetManyQueryType<TFields extends string = string> = {
  page?: number;
  pageSize?: number;
  sortBy?: TFields;
  sortOrder?: "asc" | "desc";
  search?: string;
};
