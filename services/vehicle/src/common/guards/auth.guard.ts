// auth.guard.ts
// Global secure-by-default authorization guard (registered as APP_GUARD).
// All shared logic lives in @car-repair/nest (BaseAuthGuard); this subclass
// binds it to the vehicle service's permission naming + local RolePermission
// mirror (kept fresh via the RMQ role-permission events).

import { Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { BaseAuthGuard } from '@car-repair/nest';
import { AuthService } from 'src/infrastructure-modules/auth-module/auth.service';
import { generateActionPermissionName } from 'src/infrastructure-modules/auth-module/auth.utils';

@Injectable()
export class AuthGuard extends BaseAuthGuard {
  constructor(
    reflector: Reflector,
    private readonly authService: AuthService,
  ) {
    super(reflector);
  }

  protected buildRequiredPermission(controllerName: string, handlerName: string): string {
    return generateActionPermissionName(controllerName, handlerName);
  }

  protected getRoleGrants(role: string): Promise<string[]> {
    return this.authService.getRoleGrantNames(role);
  }
}
