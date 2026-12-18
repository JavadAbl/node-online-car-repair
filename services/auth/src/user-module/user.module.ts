import { Module } from '@nestjs/common';
import { UserController } from './user.controller';
import { UserService } from './user.service';
import {
  PermissionRepository,
  RolePermissionRepository,
  UserPermissionRepository,
  UserRepository,
} from '../auth-module/auth.repositories';

// The prisma-backed repositories live here next to their main consumer
// (UserService) so UserModule has no imports — this is what breaks the
// former UserModule <-> AuthModule cycle (AuthService needs UserService,
// UserService needs the repositories, and the repositories used to sit
// only in AuthModule). AuthModule imports this module and re-exports the
// repositories for the rest of the app.
export const USER_MODULE_REPOSITORIES = [
  UserRepository,
  PermissionRepository,
  RolePermissionRepository,
  UserPermissionRepository,
] as const;

@Module({
  controllers: [UserController],
  providers: [UserService, ...USER_MODULE_REPOSITORIES],
  exports: [UserService, ...USER_MODULE_REPOSITORIES],
})
export class UserModule {}
