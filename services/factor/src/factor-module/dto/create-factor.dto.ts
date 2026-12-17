import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class CreateFactorItemDto {
  @IsOptional()
  @IsString()
  description?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  quantity?: number;

  @Type(() => Number)
  @IsInt()
  serviceId!: number;
}

export class CreateFactorDto {
  @IsString()
  @MaxLength(1000)
  description!: string | null;

  @Type(() => Number)
  @IsInt()
  customerId!: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateFactorItemDto)
  items!: CreateFactorItemDto[];
}
