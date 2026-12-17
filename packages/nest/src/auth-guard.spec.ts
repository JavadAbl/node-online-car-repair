// auth-guard.spec.ts
// Unit tests for BaseAuthGuard: @Public / @AuthenticatedOnly / permission flow.

import "reflect-metadata";
import { ExecutionContext, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AUTHENTICATED_ONLY_KEY, AuthenticatedOnly, PUBLIC_KEY, Public } from "./decorators.js";
import { BaseAuthGuard } from "./auth-guard.js";

class TestGuard extends BaseAuthGuard {
  constructor(reflector: Reflector, private readonly grants: string[]) {
    super(reflector);
  }

  protected buildRequiredPermission(controllerName: string, handlerName: string): string {
    return `test.${controllerName}.${handlerName}`;
  }

  protected getRoleGrants(): Promise<string[]> {
    return Promise.resolve(this.grants);
  }
}

/** Minimal fake ExecutionContext over handler/class metadata + headers. */
function makeContext(
  handler: Function,
  controllerClass: Function,
  headers: Record<string, string | string[] | undefined>,
): ExecutionContext {
  return {
    getType: () => "http",
    getHandler: () => handler,
    getClass: () => controllerClass,
    switchToHttp: () => ({
      getRequest: () => ({ headers }),
    }),
  } as unknown as ExecutionContext;
}

@Public()
class PublicController {
  public health() {}
}

@AuthenticatedOnly()
class IdentityOnlyController {
  public logout() {}
}

class GuardedController {
  public doThing() {}
}

describe("BaseAuthGuard", () => {
  let reflector: Reflector;
  let guard: TestGuard;

  const ctx = (headers: Record<string, string>, handler = "doThing", cls = GuardedController) =>
    makeContext((GuardedController.prototype as any)[handler] ?? function () {}, cls, headers);

  beforeEach(() => {
    reflector = new Reflector();
    guard = new TestGuard(reflector, ["test.GuardedController.doThing"]);
  });

  it("lets non-HTTP contexts (rmq consumers) pass through", async () => {
    const c = { getType: () => "rmq" } as unknown as ExecutionContext;
    await expect(guard.canActivate(c)).resolves.toBe(true);
  });

  it("skips @Public handlers entirely (no identity needed)", async () => {
    const c = makeContext(PublicController.prototype.health, PublicController, {});
    await expect(guard.canActivate(c)).resolves.toBe(true);
  });

  it("rejects anonymous requests with UnauthorizedException", async () => {
    const c = ctx({});
    await expect(guard.canActivate(c)).rejects.toThrow(UnauthorizedException);
  });

  it("@AuthenticatedOnly: passes with any identity, without permission lookup", async () => {
    const spyGrants = jest.spyOn(guard as any, "getRoleGrants");
    const c = makeContext(IdentityOnlyController.prototype.logout, IdentityOnlyController, {
      "x-user-id": "42",
      "x-user-role": "Customer",
    });
    await expect(guard.canActivate(c)).resolves.toBe(true);
    expect(spyGrants).not.toHaveBeenCalled();
  });

  it("@AuthenticatedOnly: still rejects anonymous requests", async () => {
    const c = makeContext(IdentityOnlyController.prototype.logout, IdentityOnlyController, {});
    await expect(guard.canActivate(c)).rejects.toThrow(UnauthorizedException);
  });

  it("allows Admin without grant lookup", async () => {
    const c = ctx({ "x-user-id": "1", "x-user-role": "Admin" });
    await expect(guard.canActivate(c)).resolves.toBe(true);
  });

  it("allows when a token claim covers the required permission", async () => {
    const c = ctx({
      "x-user-id": "7",
      "x-user-role": "Customer",
      "x-user-permissions": JSON.stringify(["test.GuardedController"]),
    });
    await expect(guard.canActivate(c)).resolves.toBe(true);
  });

  it("falls back to local role grants when claims do not cover", async () => {
    const c = ctx({
      "x-user-id": "7",
      "x-user-role": "Customer",
      "x-user-permissions": JSON.stringify(["other.Service.Action"]),
    });
    await expect(guard.canActivate(c)).resolves.toBe(true);
  });

  it("rejects with ForbiddenException when nothing grants the permission", async () => {
    const noGrants = new TestGuard(reflector, []);
    const c = ctx({
      "x-user-id": "7",
      "x-user-role": "Customer",
      "x-user-permissions": JSON.stringify(["other.Service.Action"]),
    });
    await expect(noGrants.canActivate(c)).rejects.toThrow(ForbiddenException);
  });
});
