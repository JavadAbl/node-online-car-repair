// auth.guard.ts
// Global secure-by-default authorization guard (registered as APP_GUARD).
// All shared mechanics live in @car-repair/nest (BaseAuthGuard); this
// subclass binds it to the auth service's permission naming and the grant
// tables THIS service owns (RolePermission + UserPermission), so
// auth-service grants are always fresh (no claims staleness for admin
// operations) — the same fallback the legacy plugins/auth.plugin.ts
// permissionGuard used.
//
// NOTE: the base class resolves role grants only (its getRoleGrants(role)
// signature cannot carry a userId). The auth service must ALSO consult the
// UserPermission table it owns, so this subclass overrides canActivate with
// the merged lookup (role grants + user grants) instead of calling
// super — the rest of the flow (secure-by-default derivation, 401, Admin
// bypass, claims fast-path) mirrors the base 1:1.

import { Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { BaseAuthGuard } from '@car-repair/nest';
import { AUTHENTICATED_ONLY_KEY, PUBLIC_KEY } from '@car-repair/nest';
import { covers, parseClaims } from '@car-repair/common';
import { Role } from 'src/infrastructure/database/generated/prisma/enums';
import { RolePermissionRepository, UserPermissionRepository } from 'src/auth-module/auth.repositories';
import { generateActionPermissionName } from './auth.utils';
import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';

function singleHeader(request: any, key: string): string | undefined {
  const value = request.headers[key];
  return Array.isArray(value) ? value[0] : value;
}

@Injectable()
export class AuthGuard extends BaseAuthGuard {
  constructor(
    reflector: Reflector,
    private readonly rolePermissionRep: RolePermissionRepository,
    private readonly userPermissionRep: UserPermissionRepository,
  ) {
    super(reflector);
  }

  protected buildRequiredPermission(controllerName: string, handlerName: string): string {
    return generateActionPermissionName(controllerName, handlerName);
  }

  protected getRoleGrants(role: string): Promise<string[]> {
    // Used only by the base flow; the overridden canActivate below calls
    // getRoleGrants + user grants directly.
    return this.resolveRoleGrants(role);
  }

  private async resolveRoleGrants(role: string): Promise<string[]> {
    const rows = await this.rolePermissionRep.findMany({
      where: { role: role as Role },
      select: { permissionName: true },
    });
    return (rows as any[]).map((row) => row.permissionName);
  }

  private async resolveUserGrants(userId: number): Promise<string[]> {
    const rows = await this.userPermissionRep.findMany({
      where: { userId },
      select: { permissionName: true },
    });
    return (rows as any[]).map((row) => row.permissionName);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // RMQ consumers are discovered as controllers (enableControllerDiscovery),
    // so this global guard also runs for RabbitMQ messages — there is no
    // HTTP request/identity there. Same check as the base class flow.
    if (context.getType() !== 'http') return true;

    const request = context.switchToHttp().getRequest();

    // Public routes (login flow): skip the guard entirely.
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    // Identity-only routes (Logout, "get my own context"): any authenticated
    // caller passes — no permission derivation, no grant lookup.
    const authenticatedOnly = this.reflector.getAllAndOverride<boolean>(AUTHENTICATED_ONLY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // Authentication: identity must be present (gateway-verified).
    const userId = singleHeader(request, 'x-user-id');
    if (!userId) throw new UnauthorizedException();

    if (authenticatedOnly) return true;

    // Required permission derived from names -> always in sync with the registry.
    const required = this.buildRequiredPermission(context.getClass().name, context.getHandler().name);

    // Admin always has access to all.
    const role = singleHeader(request, 'x-user-role') ?? '';
    if (role === 'Admin') return true;

    // 1. Fast path: permission claims from the token (role grants + user
    //    grants, computed at token issuance and injected by the gateway).
    const claims = parseClaims(singleHeader(request, 'x-user-permissions'));
    if (claims.some((grant) => covers(grant, required))) return true;

    // 2. Fresh fallback from the tables this service owns.
    const [roleGrants, userGrants] = await Promise.all([
      this.resolveRoleGrants(role),
      this.resolveUserGrants(Number(userId)),
    ]);
    const grants = [...roleGrants, ...userGrants];
    if (grants.some((grant) => covers(grant, required))) return true;

    throw new ForbiddenException();
  }
}
