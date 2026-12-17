import { Injectable } from '@nestjs/common';
import { Repository } from '../infrastructure-modules/prisma-module/common.repository';
import { PrismaProvider } from '../infrastructure-modules/prisma-module/prisma.provider';

// Auth-owned tables — thin typed wrappers over the shared repository.

@Injectable()
export class UserRepository extends Repository<'user'> {
  constructor(prismaProvider: PrismaProvider) {
    super('user', prismaProvider);
  }
}

@Injectable()
export class RefreshTokenRepository extends Repository<'refreshToken'> {
  constructor(prismaProvider: PrismaProvider) {
    super('refreshToken', prismaProvider);
  }
}

@Injectable()
export class PermissionRepository extends Repository<'permissionReference'> {
  constructor(prismaProvider: PrismaProvider) {
    super('permissionReference', prismaProvider);
  }
}

@Injectable()
export class RolePermissionRepository extends Repository<'rolePermission'> {
  constructor(prismaProvider: PrismaProvider) {
    super('rolePermission', prismaProvider);
  }
}

@Injectable()
export class UserPermissionRepository extends Repository<'userPermission'> {
  constructor(prismaProvider: PrismaProvider) {
    super('userPermission', prismaProvider);
  }
}
