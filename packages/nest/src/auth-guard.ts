// BaseAuthGuard
// Global secure-by-default authorization guard (registered as APP_GUARD).
//
// Model:
//   - Authentication is handled at the gateway (JWT verification -> trusted x-user-* headers).
//   - Authorization is handled here. Handlers are guarded BY DEFAULT; only
//     @Public() handlers are skipped. The required permission is derived from the
//     controller and handler names (same source addControllerPermissions uses),
//     so no per-handler marks are needed and nothing can drift.
//   - Admin role always has access to all.
//   - Grants are hierarchical (service -> controller -> action, dot-boundary aware).
//   - Fast path: token claims (role grants + user grants at issuance time).
//   - Fallback: this service's local RolePermission mirror (synced via RMQ).

import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AUTHENTICATED_ONLY_KEY, PUBLIC_KEY } from "./decorators.js";
import { covers, parseClaims, singleHeader } from "@car-repair/common";

/**
 * Service-agnostic authorization guard logic. Subclasses provide:
 *  - `buildRequiredPermission(controllerName, handlerName)`: service-specific
 *    permission naming (e.g. `customer.CustomerController.getManyCustomers`).
 *  - `getRoleGrants(role)`: fresh grant lookup from the service's local mirror.
 */
export abstract class BaseAuthGuard implements CanActivate {
  protected constructor(protected readonly reflector: Reflector) {}

  protected abstract buildRequiredPermission(controllerName: string, handlerName: string): string;

  protected abstract getRoleGrants(role: string): Promise<string[]>;

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // RabbitMQ subscribers (context type 'rmq'): the global APP_GUARD wraps
    // @RabbitSubscribe handlers too. There getRequest() returns the raw
    // message payload — no HTTP headers, no caller identity — and reading
    // them would crash the consumer (TypeError on x-user-id). These
    // messages are internal service-to-service events (user-create
    // replication, role-permission mirrors) published by our own services
    // over the RMQ exchange: trusted system traffic. Authorization applies
    // to HTTP routes only — let every non-HTTP context pass through.
    if (context.getType() !== "http") return true;

    // Public routes (login flow, health): skip the guard entirely.
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();

    // Identity-only routes (Logout, "get my own context"): any authenticated
    // caller passes — no permission derivation, no grant lookup. Anonymous
    // requests still fail with 401 below.
    const authenticatedOnly = this.reflector.getAllAndOverride<boolean>(AUTHENTICATED_ONLY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // Authentication: identity must be present (gateway-verified).
    const userId = singleHeader(request, "x-user-id");
    if (!userId) throw new UnauthorizedException();

    if (authenticatedOnly) return true;

    // Required permission derived from names -> always in sync with the registry.
    const required = this.buildRequiredPermission(context.getClass().name, context.getHandler().name);

    // Admin always has access to all.
    const role = singleHeader(request, "x-user-role") ?? "";
    if (role === "Admin") return true;

    // 1. Fast path: permission claims from the token.
    const claims = parseClaims(singleHeader(request, "x-user-permissions"));
    if (claims.some((grant) => covers(grant, required))) return true;

    // 2. Fallback: local RolePermission mirror (fresh via RMQ events).
    const grants = await this.getRoleGrants(role);
    if (grants.some((grant) => covers(grant, required))) return true;

    throw new ForbiddenException();
  }
}
