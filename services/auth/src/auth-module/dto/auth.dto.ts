import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { Role } from 'src/infrastructure/database/generated/prisma/enums';

export class SendOtpDto {
  @IsString()
  @MaxLength(20)
  mobile!: string;
}

export class VerifyOtpDto {
  @IsString()
  @MaxLength(20)
  mobile!: string;

  @IsString()
  @MaxLength(10)
  otp!: string;
}

export class RefreshDto {
  @IsString()
  refreshToken!: string;
}

export class LogoutDto {
  @IsString()
  refreshToken!: string;
}

export class CreateRolePermissionDto {
  @IsEnum(Role)
  role!: Role;

  @IsString()
  @MaxLength(255)
  permissionName!: string;
}

export class SyncRolePermissionsDto {
  @IsEnum(Role)
  role!: Role;

  // Legacy TypeBox: maxItems 500, uniqueItems true.
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsString({ each: true })
  permissionNames!: string[];
}

export class RoleParamDto {
  @IsEnum(Role)
  @Type(() => String)
  role!: Role;
}

export class SetUserRoleDto {
  @IsEnum(Role)
  role!: Role;
}

export class AddUserPermissionDto {
  @IsString()
  @MaxLength(255)
  name!: string;
}

export class DeleteUserPermissionDto {
  @IsString()
  @MaxLength(255)
  name!: string;
}

export class SyncUserPermissionsDto {
  // Legacy TypeBox: maxItems 500, uniqueItems true.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsString({ each: true })
  permissionNames!: string[];
}

export type IdParamsDto = { id: number };
export type PermissionSyncEvent = { name: string; type: 'Service' | 'Controller' | 'Action' }[];
