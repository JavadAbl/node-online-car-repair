import { Injectable } from '@nestjs/common';
import { PermissionType, Role } from 'src/infrastructure/database/generated/prisma/enums';
import { AuthRepository } from './auth.repository';
import { RabbitMQPublisher } from '../rmq-module/rmq-publisher.service';
import { RMQ_P_RK_PERMISSIONS } from '../rmq-module/config/rmq.config';

export type RolePermissionCreateEvent = { id: number; permissionName: string; role: Role };
export type RolePermissionDeleteEvent = { id: number };

/**
 * Mirrors this service's permission registry into the local catalog and
 * publishes it to the auth service's global catalog — legacy auth.service.ts
 * 1:1 (index.ts called setupPermissions(derivePermissionList("vehicle",
 * collectedRoutePermissions))); the Nest version derives the same list from
 * the controller prototypes.
 */
@Injectable()
export class AuthService {
  private APP_PERMISSIONS: { name: string; type: PermissionType }[] = [
    { type: PermissionType.Service, name: 'vehicle' },
  ];

  constructor(
    private readonly authRep: AuthRepository,
    private readonly rmqPublisher: RabbitMQPublisher,
  ) {}

  async setupPermissions() {
    await this.authRep.syncPermissions(this.APP_PERMISSIONS);
    await this.rmqPublisher.publishNoLog(RMQ_P_RK_PERMISSIONS, this.APP_PERMISSIONS);
  }

  addControllerPermissions(controller: any) {
    this.APP_PERMISSIONS.push({
      type: PermissionType.Controller,
      name: `${'vehicle'}.${controller.name}`,
    });

    Object.getOwnPropertyNames(controller.prototype)
      .filter((name) => name !== 'constructor' && typeof controller.prototype[name] === 'function')
      .forEach((method) =>
        this.APP_PERMISSIONS.push({
          type: PermissionType.Action,
          name: `vehicle.${controller.name}.${method}`,
        }),
      );
  }

  createRolePermission(rolePermissionEvent: RolePermissionCreateEvent) {
    const { permissionName, role, id } = rolePermissionEvent;
    return this.authRep.createRolePermission({ data: { permissionName, role, id } });
  }

  deleteRolePermission(rolePermissionEvent: RolePermissionDeleteEvent) {
    const { id } = rolePermissionEvent;
    return this.authRep.deleteRolePermission({ where: { id } });
  }

  /**
   * All permission names granted to a role in this service's local mirror.
   * Used by the guard as the fresh fallback when the token carries no
   * matching claim.
   */
  async getRoleGrantNames(role: string) {
    const roleStr = role as Role;
    const rows = await this.authRep.findManyRolePermission({
      where: { role: roleStr },
      select: { permissionName: true },
    });
    return rows.map((row) => row.permissionName);
  }
}
