import { Injectable } from '@nestjs/common';
import { BadRequestError } from '@car-repair/common';
import { buildFindManyArgs } from '@car-repair/data';
import { Role } from 'src/infrastructure/database/generated/prisma/enums';
import { RMQ_P_RK_USER_CREATE, RMQ_P_RK_USER_UPDATE } from '../infrastructure-modules/rmq-module/config/rmq.config';
import { RabbitMQPublisher } from '../infrastructure-modules/rmq-module/rmq-publisher.service';
import {
  PermissionRepository,
  RolePermissionRepository,
  UserPermissionRepository,
  UserRepository,
} from '../auth-module/auth.repositories';
import { PrismaProvider } from '../infrastructure-modules/prisma-module/prisma.provider';

type UserRef = { id: number; role: Role; isCustomer?: boolean };

@Injectable()
export class UserService {
  constructor(
    private readonly userRep: UserRepository,
    private readonly permissionRep: PermissionRepository,
    private readonly rolePermissionRep: RolePermissionRepository,
    private readonly userPermissionRep: UserPermissionRepository,
    private readonly prismaProvider: PrismaProvider,
    private readonly rmqPublisher: RabbitMQPublisher,
  ) {}

  async getOrCreateUserForLogin(mobile: string) {
    let user = await this.userRep.findUnique({ where: { mobile } });
    if (!user) {
      user = await this.userRep.create({ data: { mobile, role: Role.Customer, isCustomer: true } });
      await this.rmqPublisher.publish(RMQ_P_RK_USER_CREATE, user);
    } else if (!user.isCustomer) {
      // Every OTP login makes the user a customer. A staff account provisioned
      // ahead of its first login (Operator/Technician/Admin) has no customer
      // profile yet; flip the flag and let customer-service create it.
      user = await this.userRep.update({ where: { id: user.id }, data: { isCustomer: true } });
      await this.rmqPublisher.publish(RMQ_P_RK_USER_UPDATE, user);
    }
    return user;
  }

  async provisionTechnicianUser(mobile: string) {
    const existing = await this.userRep.findUnique({ where: { mobile } });
    if (existing) {
      if (existing.role !== Role.Technician) {
        const updated = await this.userRep.update({
          where: { id: existing.id },
          data: { role: Role.Technician },
        });
        await this.rmqPublisher.publish(RMQ_P_RK_USER_UPDATE, updated);
        return updated;
      }
      return existing;
    }

    const user = await this.userRep.create({
      data: { mobile, role: Role.Technician, isCustomer: false },
    });
    await this.rmqPublisher.publish(RMQ_P_RK_USER_CREATE, user);
    return user;
  }

  /**
   * Claims for the JWT `permissions` field:
   * role grants (RolePermission rows for the user's role)
   * united with user grants (UserPermission rows for the user).
   * Top-level names only; hierarchy is resolved at guard time.
   */
  async getUserClaims(user: UserRef): Promise<string[]> {
    const roles = user.isCustomer
      ? [...new Set([user.role, Role.Customer])]
      : [user.role];
    const [roleGrants, userGrants] = await Promise.all([
      this.rolePermissionRep.findMany({
        where: { role: { in: roles } },
        select: { permissionName: true },
      }),
      this.userPermissionRep.findMany({ where: { userId: user.id }, select: { permissionName: true } }),
    ]);

    const names = [
      ...(roleGrants as any[]).map((row) => row.permissionName),
      ...(userGrants as any[]).map((row) => row.permissionName),
    ];
    return [...new Set(names)];
  }

  async getMany(query: any) {
    const predicate = buildFindManyArgs(query, { searchableFields: ['mobile'] });
    return this.userRep.findMany(predicate);
  }

  async setUserRole(userId: number, payload: { role: Role }): Promise<void> {
    const { role } = payload;
    await this.userRep.findAndCheckExistsBy({ where: { id: userId } }, 'id', userId);
    const updated = await this.userRep.update({ where: { id: userId }, data: { role } });
    await this.rmqPublisher.publish(RMQ_P_RK_USER_UPDATE, updated);
  }

  async addUserPermission(userId: number, payload: { name: string }): Promise<void> {
    const { name } = payload;
    await this.userRep.findAndCheckExistsBy({ where: { id: userId } }, 'id', userId);
    await this.permissionRep.findAndCheckExistsBy({ where: { name } }, 'name', name);
    await this.userPermissionRep.checkDuplicateBy(
      { where: { userId, permissionName: name } },
      'name',
      name,
    );
    this.userPermissionRep.create({ data: { userId, permissionName: name } });
  }

  async removeUserPermission(userId: number, payload: { name: string }): Promise<void> {
    const { name } = payload;
    await this.userRep.findAndCheckExistsBy({ where: { id: userId } }, 'id', userId);
    await this.permissionRep.findAndCheckExistsBy({ where: { name } }, 'name', name);
    const userPermission = (await this.userPermissionRep.findAndCheckExistsBy(
      { where: { userId, permissionName: name } },
      'name',
      name,
    ))!;
    await this.userPermissionRep.remove({ where: { id: userPermission.id, userId, permissionName: name } });
  }

  async getUserPermissions(userId: number) {
    await this.userRep.findAndCheckExistsBy({ where: { id: userId } }, 'id', userId);
    // User grants: UserPermission rows linked to this user (not role grants).
    const rows = await this.userPermissionRep.findMany({
      where: { userId },
      select: { permissionName: true },
    });
    return (rows as any[]).map((row) => ({ name: row.permissionName }));
  }

  /**
   * Replaces a user's personal grants with the submitted list in one atomic save
   * (the user-grant twin of authService.syncRolePermissions):
   *
   *   1. the target user must exist
   *   2. every submitted name must exist in the permission catalog (fail-closed)
   *   3. diff against the current rows -> only real changes hit the database
   *   4. persist add+remove inside ONE transaction
   *
   * No RMQ fan-out: user grants live only in the auth database and enter the
   * picture as JWT claims (re-derived at issue/refresh), so there is nothing to
   * mirror downstream. The change reaches the user's token at their next
   * refresh (<= 15m worst case, the access-token TTL).
   */
  async syncUserPermissions(userId: number, payload: { permissionNames: string[] }) {
    const desired = [...new Set(payload.permissionNames)];

    await this.userRep.findAndCheckExistsBy({ where: { id: userId } }, 'id', userId);

    // Fail-closed on unknown names: a typo must never silently grant nothing.
    if (desired.length > 0) {
      const known = await this.permissionRep.findMany({ where: { name: { in: desired } } });
      if ((known as any[]).length !== desired.length) {
        const knownNames = new Set((known as any[]).map((k) => k.name));
        const unknown = desired.filter((name) => !knownNames.has(name));
        throw new BadRequestError(`Unknown permission(s): ${unknown.join(', ')}`);
      }
    }

    const current = await this.userPermissionRep.findMany({ where: { userId } });
    const currentNames = new Set((current as any[]).map((row) => row.permissionName));
    const toAdd = desired.filter((name) => !currentNames.has(name));
    const toRemove = (current as any[]).filter((row) => !desired.includes(row.permissionName));

    if (toAdd.length > 0 || toRemove.length > 0) {
      await this.prismaProvider.$transaction(async (tx) => {
        if (toRemove.length > 0) {
          await tx.userPermission.deleteMany({
            where: { id: { in: toRemove.map((row) => row.id) } },
          });
        }
        if (toAdd.length > 0) {
          await tx.userPermission.createMany({
            data: toAdd.map((permissionName) => ({ userId, permissionName })),
          });
        }
      });
    }

    const rows = await this.userPermissionRep.findMany({
      where: { userId },
      select: { permissionName: true },
      orderBy: { permissionName: 'asc' },
    });
    return (rows as any[]).map((row) => ({ name: row.permissionName }));
  }

  async getUserById(id: number) {
    return this.userRep.findFirst({
      where: { id },
      select: { id: true, mobile: true, role: true, isCustomer: true },
    });
  }
}
