import { Injectable } from '@nestjs/common';
import { Prisma } from 'src/infrastructure/database/generated/prisma/client';
import { PermissionType } from 'src/infrastructure/database/generated/prisma/enums';
import { PrismaProvider } from '../prisma-module/prisma.provider';

@Injectable()
export class AuthRepository {
  constructor(private readonly prismaProvider: PrismaProvider) {}

  findFirstRolePermission(criteria: Prisma.RolePermissionFindFirstArgs) {
    return this.prismaProvider.rolePermission.findFirst(criteria);
  }

  findManyRolePermission(criteria: Prisma.RolePermissionFindManyArgs) {
    return this.prismaProvider.rolePermission.findMany(criteria);
  }

  createRolePermission(criteria: Prisma.RolePermissionCreateArgs) {
    return this.prismaProvider.rolePermission.create(criteria);
  }

  deleteRolePermission(criteria: Prisma.RolePermissionDeleteArgs) {
    return this.prismaProvider.rolePermission.delete(criteria);
  }

  /**
   * Sync this service's permission registry into the local catalog — legacy
   * auth.repository.ts logic 1:1: delete THIS service's permissions that are
   * no longer declared (the startsWith guard keeps the deletion scoped to
   * this service, so other services' catalogs survive) and upsert the rest.
   */
  async syncPermissions(permissions: { name: string; type: PermissionType }[]) {
    const serviceEntry = permissions.find((p) => p.type === 'Service');
    if (!serviceEntry) throw new Error('Permission sync payload is missing its Service entry');

    await this.prismaProvider.$transaction(async (tx) => {
      // 1. Extract the names of the incoming permissions
      const incomingNames = permissions.map((p) => p.name);

      // 2. Delete THIS service's permissions that are no longer declared.
      await tx.permission.deleteMany({
        where: { name: { notIn: incomingNames, startsWith: serviceEntry.name } },
      });

      // 3. Upsert (Update or Insert) the incoming permissions
      for (const permission of permissions) {
        await tx.permission.upsert({
          where: { name: permission.name },
          update: { type: permission.type },
          create: { name: permission.name, type: permission.type },
        });
      }
    });
  }
}
