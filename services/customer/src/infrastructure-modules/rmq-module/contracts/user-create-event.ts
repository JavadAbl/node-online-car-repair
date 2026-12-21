import { Exclude, Expose } from 'class-transformer';
import { IsBoolean, IsInt, IsNotEmpty, IsString } from 'class-validator';
@Exclude()
export class UserCreateEvent {
  @Expose()
  @IsInt()
  id: number;

  @Expose()
  @IsString()
  @IsNotEmpty()
  mobile: string;

  @Expose()
  @IsBoolean()
  isCustomer: boolean;
}
