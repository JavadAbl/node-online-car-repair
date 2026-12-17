import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * List-query DTO shared by the getMany endpoints (legacy GetManyQuerySchema).
 * All fields arrive as strings from the query string; @Type(() => Number)
 * coerces page/pageSize the way the legacy Zod consumers did downstream
 * (buildFindManyArgs consumes them as numbers).
 */
export class GetManyQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  pageSize?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  sortBy?: string;

  @IsOptional()
  @IsEnum(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';

  @IsOptional()
  @IsString()
  @MaxLength(255)
  search?: string;
}
