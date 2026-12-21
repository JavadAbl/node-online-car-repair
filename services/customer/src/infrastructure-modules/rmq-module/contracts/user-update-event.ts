import { Exclude, Expose } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsNotEmpty, IsString } from 'class-validator';
import { Role } from 'src/generated/prisma/enums';

@Exclude()
export class UserUpdateEvent {
  @Expose()
  @IsInt()
  id: number;

  @Expose()
  @IsString()
  @IsNotEmpty()
  mobile: string;

  @Expose()
  @IsEnum(Role)
  role: Role;

  @Expose()
  @IsBoolean()
  isCustomer: boolean;
}
