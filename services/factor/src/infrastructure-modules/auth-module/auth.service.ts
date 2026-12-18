import { Injectable } from '@nestjs/common';
import {
  generateActionPermissionName,
  generateControllerPermissionName,
  SERVICE_PERMISSION,
} from './auth.utils';
import { RabbitMQPublisher } from '../rmq-module/rmq-publisher.service';
import { RMQ_P_RK_PERMISSIONS } from '../rmq-module/config/rmq.config';

/**
 * Builds this service's permission catalog from the controller prototypes and
 * publishes it to the auth service's global catalog at boot — same registry
 * content the legacy index.ts built from permissions.ts maps
 * (derivePermissionList(SERVICE_PERMISSION, collectFactorPermissions())).
 *
 * NOTE: factor keeps NO local RolePermission mirror (unlike customer). The
 * legacy useAuth decided from token claims only; AuthGuard.getRoleGrants
 * therefore returns [] so the guard's fallback path never grants anything.
 */
@Injectable()
export class AuthService {
  // The Service entry MUST be first, like every other service: auth's
  // syncPermission finds it to scope the catalog's deleteMany prefix
  // guard, and rejects payloads without one ("missing its Service entry").
  private APP_PERMISSIONS: { name: string; type: 'Service' | 'Controller' | 'Action' }[] = [
    { type: 'Service', name: SERVICE_PERMISSION },
  ];

  constructor(private readonly rmqPublisher: RabbitMQPublisher) {}

  async setupPermissions() {
    await this.rmqPublisher.publishNoLog(RMQ_P_RK_PERMISSIONS, this.APP_PERMISSIONS);
  }

  addControllerPermissions(controller: any) {
    this.APP_PERMISSIONS.push({
      type: 'Controller',
      name: generateControllerPermissionName(controller.name),
    });

    Object.getOwnPropertyNames(controller.prototype)
      .filter((name) => name !== 'constructor' && typeof controller.prototype[name] === 'function')
      .forEach((method) =>
        this.APP_PERMISSIONS.push({
          type: 'Action',
          name: generateActionPermissionName(controller.name, method),
        }),
      );
  }

  /** Grant lookup from a local mirror — factor has none; claims-only auth. */
  getRoleGrantNames(): Promise<string[]> {
    return Promise.resolve([]);
  }
}

