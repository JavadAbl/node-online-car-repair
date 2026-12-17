import { Test } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { AuthGuard } from './auth.guard';
import { AuthService } from 'src/infrastructure-modules/auth-module/auth.service';
import { ExecutionContext } from '@nestjs/common';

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

describe('factor AuthGuard', () => {
  let guard: AuthGuard;
  let authService: { getRoleGrantNames: jest.Mock };

  beforeEach(async () => {
    authService = { getRoleGrantNames: jest.fn().mockResolvedValue([]) };
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthGuard,
        Reflector,
        { provide: AuthService, useValue: authService },
      ],
    }).compile();
    guard = moduleRef.get(AuthGuard);
  });

  it('derives the legacy permission string from controller+handler names', async () => {
    const ctx = makeContext(
      { 'x-user-id': '7', 'x-user-permissions': JSON.stringify(['factor.FactorController.GetFactors']) },
      'GetFactors',
      'FactorController',
    );
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('grants access to Admin without claims', async () => {
    const ctx = makeContext({ 'x-user-id': '1', 'x-user-role': 'Admin' }, 'CreatePayment', 'PaymentController');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('accepts controller-level grants (hierarchical coverage)', async () => {
    const ctx = makeContext(
      {
        'x-user-id': '7',
        'x-user-permissions': JSON.stringify(['factor.PaymentController']),
      },
      'GetPaymentById',
      'PaymentController',
    );
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('rejects callers without matching claims (factor keeps no grant mirror)', async () => {
    const ctx = makeContext(
      { 'x-user-id': '7', 'x-user-permissions': JSON.stringify(['other.Thing']) },
      'DeleteFactor',
      'FactorController',
    );
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    // fallback path consulted the (empty) mirror
    expect(authService.getRoleGrantNames).toHaveBeenCalled();
  });

  it('rejects anonymous requests with 401', async () => {
    const ctx = makeContext({}, 'GetFactors', 'FactorController');
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });
});
