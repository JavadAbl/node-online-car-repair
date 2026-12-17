import { Test } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { AuthGuard } from './auth.guard';
import { AuthService } from 'src/infrastructure-modules/auth-module/auth.service';
import { ExecutionContext } from '@nestjs/common';

// The real AuthService pulls the Prisma provider chain (generated client)
// which jest cannot load in CJS mode; the guard only needs the class token.
jest.mock('src/infrastructure-modules/auth-module/auth.service', () => ({
  AuthService: class AuthService {},
}));

function makeContext(headers: Record<string, string>, handlerName: string, controllerName: string) {
  const handler = { name: handlerName };
  const clazz = { name: controllerName };
  return {
    getType: () => 'http',
    getHandler: () => handler,
    getClass: () => clazz,
    switchToHttp: () => ({ getRequest: () => ({ headers }) }),
  } as unknown as ExecutionContext;
}

describe('vehicle AuthGuard', () => {
  let guard: AuthGuard;
  let authService: { getRoleGrantNames: jest.Mock };

  beforeEach(async () => {
    authService = { getRoleGrantNames: jest.fn() };
    const moduleRef = await Test.createTestingModule({
      providers: [AuthGuard, Reflector, { provide: AuthService, useValue: authService }],
    }).compile();
    guard = moduleRef.get(AuthGuard);
  });

  it('derives the legacy permission string from controller+handler names', async () => {
    const ctx = makeContext(
      { 'x-user-id': '7', 'x-user-permissions': JSON.stringify(['vehicle.VehicleController.GetAllVehicles']) },
      'GetAllVehicles',
      'VehicleController',
    );
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('falls back to the local RolePermission mirror when claims miss', async () => {
    authService.getRoleGrantNames.mockResolvedValue(['vehicle.VehicleServiceController.GetAllVehicleServices']);
    const ctx = makeContext(
      { 'x-user-id': '7', 'x-user-permissions': JSON.stringify(['other.Thing']) },
      'GetAllVehicleServices',
      'VehicleServiceController',
    );
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(authService.getRoleGrantNames).toHaveBeenCalledWith('');
  });

  it('rejects when neither claims nor the mirror grant the permission', async () => {
    authService.getRoleGrantNames.mockResolvedValue([]);
    const ctx = makeContext(
      { 'x-user-id': '7', 'x-user-permissions': JSON.stringify(['other.Thing']) },
      'DeleteVehicle',
      'VehicleController',
    );
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('grants Admin unconditionally', async () => {
    const ctx = makeContext({ 'x-user-id': '1', 'x-user-role': 'Admin' }, 'CreateVehicle', 'VehicleController');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(authService.getRoleGrantNames).not.toHaveBeenCalled();
  });

  it('rejects anonymous requests with 401', async () => {
    const ctx = makeContext({}, 'GetVehicleById', 'VehicleController');
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });
});
