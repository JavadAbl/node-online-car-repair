import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SeedService } from './seed.service';
import { RefreshTokenRepository } from './auth.repositories';
import { TokenService } from './token.service';
import { OtpMock } from './otp-mock';
import { HealthController } from './health.controller';
import {
  UserModule,
} from '../user-module/user.module';

// The prisma-backed repositories (User/Permission/RolePermission/
// UserPermission) live in UserModule next to UserService — their main
// consumer — and are re-exported here so that AuthModule's own services,
// the RmqModule consumers and the APP_GUARD AuthGuard (resolved in
// AppModule's context, which sees AuthModule's exports) can inject them.
// Keeping them OUT of AuthModule's providers breaks the UserModule <->
// AuthModule cycle: UserService needs the repositories, AuthService needs
// UserService, and the repositories used to sit only in AuthModule.
@Module({
  imports: [UserModule],
  controllers: [AuthController, HealthController],
  providers: [RefreshTokenRepository, TokenService, OtpMock, AuthService, SeedService],
  exports: [AuthService, SeedService, UserModule],
})
export class AuthModule {}
