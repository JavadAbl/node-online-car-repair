import { Type } from 'class-transformer';
import { IsDate, IsEnum, IsInt, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaymentMethod, PaymentStatus } from 'src/infrastructure/database/generated/prisma/enums';

export class CreatePaymentDto {
  @Type(() => Number)
  @IsInt()
  amount!: number;

  @IsEnum(PaymentMethod)
  method!: PaymentMethod;

  @Type(() => Number)
  @IsInt()
  factorId!: number;

  @IsString()
  @MaxLength(255)
  transactionId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @IsOptional()
  @IsEnum(PaymentStatus)
  status?: PaymentStatus;

  @IsOptional()
  @IsDate()
  paidAt?: Date | null;
}

export class UpdatePaymentDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  amount?: number;

  @IsOptional()
  @IsEnum(PaymentMethod)
  method?: PaymentMethod;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  factorId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  transactionId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @IsOptional()
  @IsEnum(PaymentStatus)
  status?: PaymentStatus;

  @IsOptional()
  @IsDate()
  paidAt?: Date | null;
}
