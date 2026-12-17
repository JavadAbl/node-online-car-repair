import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class UpdateFactorItemDto {
  @IsOptional()
  @IsString()
  description?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  quantity?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  serviceId?: number;
}

export class UpdateFactorDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  customerId?: number;

  // Legacy UpdateFactorSchema required items (non-optional array); the
  // service still treats empty/absent items as "basic info only" update.
  // Keep the array optional in the DTO so a missing field maps to the
  // legacy `items && items.length > 0` branch.
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateFactorItemDto)
  items?: UpdateFactorItemDto[];
}
