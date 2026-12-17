import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  FuelType,
  TransmissionType,
  VehicleStatus,
} from 'src/infrastructure/database/generated/prisma/enums';

export class CreateVehicleDto {
  @IsString()
  @MaxLength(255)
  vin!: string;

  @IsString()
  @MaxLength(100)
  make!: string;

  @IsString()
  @MaxLength(100)
  model!: string;

  @Type(() => Number)
  @IsInt()
  year!: number;

  @IsString()
  @MaxLength(100)
  trim!: string;

  @IsEnum(FuelType)
  fuelType!: FuelType;

  @IsEnum(TransmissionType)
  transmission!: TransmissionType;

  @IsString()
  @MaxLength(100)
  engine!: string;

  @IsString()
  @MaxLength(50)
  color!: string;

  @Type(() => Number)
  @IsInt()
  mileage!: number;

  @IsString()
  @MaxLength(50)
  licensePlate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  state?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string | null;
}

export class UpdateVehicleDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  vin?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  make?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  model?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  year?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  trim?: string;

  @IsOptional()
  @IsEnum(FuelType)
  fuelType?: FuelType;

  @IsOptional()
  @IsEnum(TransmissionType)
  transmission?: TransmissionType;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  engine?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  color?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  mileage?: number;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  licensePlate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  state?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  customerId?: number;

  @IsOptional()
  @IsEnum(VehicleStatus)
  status?: VehicleStatus;

  @IsOptional()
  @IsBoolean()
  isDeleted?: boolean;
}
