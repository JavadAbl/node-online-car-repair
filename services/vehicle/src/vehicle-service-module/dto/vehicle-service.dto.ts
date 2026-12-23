import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsInt, IsOptional, IsString, MaxLength } from 'class-validator';
import { VehicleServiceStatus } from '../../infrastructure/database/generated/prisma/enums';

export class CreateVehicleServiceDto {
  @IsDateString()
  serviceDate!: string;

  @Type(() => Number)
  @IsInt()
  mileageAtService!: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @Type(() => Number)
  @IsInt()
  vehicleId!: number;

  @Type(() => Number)
  @IsInt()
  serviceId!: number;

  @Type(() => Number)
  @IsInt()
  technicianId!: number;
}

export class UpdateVehicleServiceDto {
  @IsOptional()
  @IsDateString()
  serviceDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  mileageAtService?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  technicianName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  vehicleId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  serviceId?: number;
}

export class UpdateTechnicianVehicleServiceStatusDto {
  @IsEnum(VehicleServiceStatus)
  status!: VehicleServiceStatus;
}
