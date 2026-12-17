// auth.guard.ts
// Global secure-by-default authorization guard (registered as APP_GUARD).
// All shared logic lives in @car-repair/nest (BaseAuthGuard); this subclass
// binds it to the factor service's permission naming. Role-grant lookup
// returns [] (factor keeps no local permission mirror — decisions are made
// from gateway-injected token claims, exactly like the legacy useAuth).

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

  protected getRoleGrants(_role: string): Promise<string[]> {
    // factor keeps no local permission mirror — decisions are claims-only.
    return this.authService.getRoleGrantNames();
  }
}
