import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SeedService } from './seed.service';
import {
  PermissionRepository,
  RefreshTokenRepository,
  RolePermissionRepository,
  UserPermissionRepository,
  UserRepository,
} from './auth.repositories';
import { TokenService } from './token.service';
import { OtpMock } from './otp-mock';
import { HealthController } from './health.controller';
import { UserModule } from '../user-module/user.module';

@Module({
  imports: [UserModule],
  controllers: [AuthController, HealthController],
  providers: [
    UserRepository,
    RefreshTokenRepository,
    PermissionRepository,
    RolePermissionRepository,
    UserPermissionRepository,
    TokenService,
    OtpMock,
    AuthService,
    SeedService,
  ],
  exports: [AuthService, SeedService],
})
export class AuthModule {}
