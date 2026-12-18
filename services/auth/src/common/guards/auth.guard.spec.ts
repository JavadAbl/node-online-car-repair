import { Test } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from './auth.guard';
import {
  RolePermissionRepository,
  UserPermissionRepository,
} from 'src/auth-module/auth.repositories';

// The repositories transitively import the generated Prisma client, which
// jest cannot load in CJS mode; the guard only needs the class tokens.
jest.mock('src/auth-module/auth.repositories', () => ({
  RolePermissionRepository: class RolePermissionRepository {},
  UserPermissionRepository: class UserPermissionRepository {},
}));

function makeContext(
  headers: Record<string, string>,
  handlerName: string,
  controllerName: string,
  metadata: { public?: boolean; authenticatedOnly?: boolean } = {},
) {
  const handler = { name: handlerName, __isPublic: metadata.public, __authOnly: metadata.authenticatedOnly };
  const clazz = { name: controllerName };
  return {
    getType: () => 'http',
    getHandler: () => handler,
    getClass: () => clazz,
    switchToHttp: () => ({ getRequest: () => ({ headers }) }),
  } as unknown as ExecutionContext;
}

describe('auth AuthGuard (merged role+user grant fallback)', () => {
  let guard: AuthGuard;
  let rolePermissionRep: { findMany: jest.Mock };
  let userPermissionRep: { findMany: jest.Mock };

  const setup = async () => {
    rolePermissionRep = { findMany: jest.fn().mockResolvedValue([]) };
    userPermissionRep = { findMany: jest.fn().mockResolvedValue([]) };
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthGuard,
        Reflector,
        { provide: RolePermissionRepository, useValue: rolePermissionRep },
        { provide: UserPermissionRepository, useValue: userPermissionRep },
      ],
    }).compile();
    guard = moduleRef.get(AuthGuard);
  };

  const HEADERS = (extra: Record<string, string> = {}) => ({
    'x-user-id': '7',
    ...extra,
  });

  it('derives auth.AuthController.GetRoles and allows matching claims', async () => {
    await setup();
    const ctx = makeContext(
      HEADERS({ 'x-user-permissions': JSON.stringify(['auth.AuthController.GetRoles']) }),
      'GetRoles',
      'AuthController',
    );
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('falls back to the OWNED tables: role grants + user grants merged', async () => {
    await setup();
    rolePermissionRep.findMany.mockResolvedValue([{ permissionName: 'auth.AuthController.SyncRolePermissions' }]);
    userPermissionRep.findMany.mockResolvedValue([{ permissionName: 'other.Thing' }]);

    const ctx = makeContext(HEADERS(), 'SyncRolePermissions', 'AuthController');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(userPermissionRep.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ userId: 7 }) }),
    );
  });

  it('allows a user grant that the role does not have (the legacy merged lookup)', async () => {
    await setup();
    rolePermissionRep.findMany.mockResolvedValue([]);
    userPermissionRep.findMany.mockResolvedValue([{ permissionName: 'auth.UserController.SetUserRole' }]);

    const ctx = makeContext(HEADERS(), 'SetUserRole', 'UserController');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('rejects when neither claims nor owned tables grant the permission', async () => {
    await setup();
    const ctx = makeContext(HEADERS(), 'DeleteRolePermission', 'AuthController');
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('rejects anonymous requests with 401', async () => {
    await setup();
    const ctx = makeContext({}, 'GetRoles', 'AuthController');
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('grants Admin unconditionally without touching the grant tables', async () => {
    await setup();
    const ctx = makeContext(HEADERS({ 'x-user-role': 'Admin' }), 'GetManyUsers', 'UserController');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(rolePermissionRep.findMany).not.toHaveBeenCalled();
  });

  it('passes non-HTTP (RMQ consumer) contexts without reading a request — regression for the consumer crash', async () => {
    await setup();
    // PermissionSyncConsumer is discovered as a controller
    // (enableControllerDiscovery), so this global guard also runs for
    // RabbitMQ messages; switchToHttp().getRequest() is undefined there.
    const rmqCtx = {
      getType: () => 'rmq',
      getHandler: () => ({ name: 'handlePermissionSync' }),
      getClass: () => ({ name: 'PermissionSyncConsumer' }),
      switchToHttp: () => ({ getRequest: () => undefined }),
    } as unknown as ExecutionContext;
    await expect(guard.canActivate(rmqCtx)).resolves.toBe(true);
  });
});
