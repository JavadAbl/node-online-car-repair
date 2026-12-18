import { AuthService } from './auth.service';
import { type OtpStore } from '../infrastructure-modules/cache-module/otp.store';

// The repositories transitively import the generated Prisma client, which
// jest cannot load in CJS mode; tests mock the module wholesale. The mock
// factory replaces every named export auth.service imports, so the class
// imports themselves are unnecessary here.
jest.mock('./auth.repositories', () => ({
  UserRepository: class UserRepository {},
  RefreshTokenRepository: class RefreshTokenRepository {},
  PermissionRepository: class PermissionRepository {},
  RolePermissionRepository: class RolePermissionRepository {},
  UserPermissionRepository: class UserPermissionRepository {},
}));
jest.mock('../infrastructure-modules/prisma-module/prisma.provider', () => ({
  PrismaProvider: class PrismaProvider {},
}));

describe('AuthService.sendOtp / verifyOtp', () => {
  const makeService = (mocks: {
    otpStore?: Partial<Record<keyof OtpStore, jest.Mock>>;
    mockCode?: string | null;
    userService?: any;
    tokens?: { accessToken: string; refreshToken: string };
  }) => {
    const otpStore = {
      hasCooldown: jest.fn().mockResolvedValue(false),
      getSendCount: jest.fn().mockResolvedValue(0),
      incrSendCount: jest.fn().mockResolvedValue(1),
      setCode: jest.fn(),
      startCooldown: jest.fn(),
      resetFailedAttempts: jest.fn(),
      getCode: jest.fn(),
      deleteCode: jest.fn(),
      getFailedAttempts: jest.fn().mockResolvedValue(0),
      incrFailedAttempts: jest.fn(),
      ...mocks.otpStore,
    } as any;
    const redis = { checkConnection: jest.fn() } as any;
    const otpMock = { code: mocks.mockCode ?? null } as any;
    const tokenService = { generateTokens: jest.fn().mockReturnValue(mocks.tokens ?? null) } as any;
    const userService =
      mocks.userService ?? ({ getOrCreateUserForLogin: jest.fn(), getUserClaims: jest.fn() } as any);
    const rmqPublisher = { publish: jest.fn(), publishNoLog: jest.fn() } as any;
    const refreshTokenRep = { create: jest.fn(), findUnique: jest.fn(), updateMany: jest.fn(), deleteMany: jest.fn() } as any;
    const permissionRep = {} as any;
    const rolePermissionRep = {} as any;
    const userRep = {} as any;
    const userPermissionRep = {} as any;
    const prismaProvider = { $transaction: jest.fn() } as any;

    const service = new AuthService(
      otpStore,
      redis,
      otpMock,
      tokenService,
      userService,
      rmqPublisher,
      refreshTokenRep,
      permissionRep,
      rolePermissionRep,
      userRep,
      prismaProvider,
      userPermissionRep,
    );
    return { service, otpStore, refreshTokenRep, userService };
  };

  it('rejects an invalid mobile format with BadRequest', async () => {
    const { service } = makeService({});
    await expect(service.sendOtp({ mobile: '12345' })).rejects.toThrow('Invalid mobile');
  });

  it('throttles when the cooldown is active (429 TooManyRequests)', async () => {
    const { service } = makeService({ otpStore: { hasCooldown: jest.fn().mockResolvedValue(true) } });
    await expect(service.sendOtp({ mobile: '09121234567' })).rejects.toThrow(/wait 60s/);
  });

  it('throttles when the window cap is exceeded', async () => {
    const { service } = makeService({ otpStore: { getSendCount: jest.fn().mockResolvedValue(3) } });
    await expect(service.sendOtp({ mobile: '09121234567' })).rejects.toThrow(/Too many otp requests/);
  });

  it('stores a fresh code, starts cooldown and resets attempts on allow', async () => {
    const { service, otpStore } = makeService({ mockCode: null });
    await service.sendOtp({ mobile: '09121234567' });

    expect(otpStore.setCode).toHaveBeenCalledTimes(1);
    expect(otpStore.setCode.mock.calls[0][1]).toMatch(/^\d{6}$/); // random 6-digit
    expect(otpStore.startCooldown).toHaveBeenCalledWith('09121234567');
    expect(otpStore.resetFailedAttempts).toHaveBeenCalledWith('09121234567');
  });

  it('uses the dev fixed code when the mock is enabled (real pipeline otherwise)', async () => {
    const { service, otpStore } = makeService({ mockCode: '123456' });
    await service.sendOtp({ mobile: '09121234567' });
    expect(otpStore.setCode).toHaveBeenCalledWith('09121234567', '123456');
  });

  it('rejects verification when no code exists (expired)', async () => {
    const { service } = makeService({ otpStore: { getCode: jest.fn().mockResolvedValue(null) } });
    await expect(
      service.verifyOtp({ mobile: '09121234567', otp: '123456' }),
    ).rejects.toThrow('Otp code was expired');
  });

  it('counts a wrong attempt and reports attempts left', async () => {
    const { service, otpStore } = makeService({
      otpStore: { getCode: jest.fn().mockResolvedValue('123456'), getFailedAttempts: jest.fn().mockResolvedValue(0) },
    });
    await expect(
      service.verifyOtp({ mobile: '09121234567', otp: '000000' }),
    ).rejects.toThrow('Wrong otp code (4 attempt(s) left)');
    expect(otpStore.incrFailedAttempts).toHaveBeenCalledWith('09121234567');
  });

  it('voids the code after the final wrong attempt', async () => {
    const { service, otpStore } = makeService({
      otpStore: {
        getCode: jest.fn().mockResolvedValue('123456'),
        getFailedAttempts: jest.fn().mockResolvedValue(4),
        deleteCode: jest.fn(),
      },
    });
    await expect(
      service.verifyOtp({ mobile: '09121234567', otp: '000000' }),
    ).rejects.toThrow('Wrong otp code; request a new code');
    expect(otpStore.deleteCode).toHaveBeenCalledWith('09121234567');
  });

  it('burns the code, resets attempts and issues a session on match', async () => {
    const user = { id: 42, role: 'Customer' };
    const tokens = { accessToken: 'a', refreshToken: 'r' };
    const userService = {
      getOrCreateUserForLogin: jest.fn().mockResolvedValue(user),
      getUserClaims: jest.fn().mockResolvedValue(['auth.AuthController.GetRoles']),
    };
    const { service, otpStore, refreshTokenRep } = makeService({
      otpStore: { getCode: jest.fn().mockResolvedValue('123456') },
      userService,
      tokens,
    });

    const result = await service.verifyOtp({ mobile: '09121234567', otp: '123456' }, {
      ip: '1.2.3.4',
      userAgent: 'jest',
    });
    expect(result).toBe(tokens);
    expect(otpStore.deleteCode).toHaveBeenCalledWith('09121234567'); // burned: no replay
    expect(otpStore.resetFailedAttempts).toHaveBeenCalledWith('09121234567');
    // RefreshToken row is created BEFORE the pair is signed (fail-closed)
    expect(refreshTokenRep.create).toHaveBeenCalledTimes(1);
    expect(refreshTokenRep.create.mock.calls[0][0].data.userId).toBe(42);
  });
});

describe('AuthService.syncPermission (P2034 write-conflict retry)', () => {
  const makeSyncService = (behavior: 'ok' | 'conflictOnce' | 'alwaysConflicts' | 'otherError') => {
    const prismaProvider = { $transaction: jest.fn() } as any;
    let calls = 0;
    prismaProvider.$transaction.mockImplementation(async () => {
      calls += 1;
      if (behavior === 'ok') return;
      if (behavior === 'conflictOnce' && calls === 1) {
        throw Object.assign(new Error('write conflict'), { code: 'P2034' });
      }
      if (behavior === 'alwaysConflicts') {
        throw Object.assign(new Error('write conflict'), { code: 'P2034' });
      }
      if (behavior === 'otherError') throw new Error('something else');
    });
    const service = new AuthService(
      {} as any, {} as any, {} as any, {} as any, {} as any,
      { publish: jest.fn(), publishNoLog: jest.fn() } as any,
      {} as any, {} as any, {} as any, {} as any,
      prismaProvider, {} as any,
    );
    return { service, prismaProvider };
  };

  const PAYLOAD = [
    { name: 'factor', type: 'Service' },
    { name: 'factor.FactorController', type: 'Controller' },
  ] as any;

  it('retries a P2034 write conflict and succeeds on the second attempt', async () => {
    const { service, prismaProvider } = makeSyncService('conflictOnce');
    await expect(service.syncPermission(PAYLOAD)).resolves.toBeUndefined();
    expect(prismaProvider.$transaction).toHaveBeenCalledTimes(2);
  });

  it('gives up after 3 P2034 attempts and rethrows', async () => {
    const { service, prismaProvider } = makeSyncService('alwaysConflicts');
    await expect(service.syncPermission(PAYLOAD)).rejects.toThrow('write conflict');
    expect(prismaProvider.$transaction).toHaveBeenCalledTimes(3);
  });

  it('does NOT retry non-P2034 errors', async () => {
    const { service, prismaProvider } = makeSyncService('otherError');
    await expect(service.syncPermission(PAYLOAD)).rejects.toThrow('something else');
    expect(prismaProvider.$transaction).toHaveBeenCalledTimes(1);
  });

  it('still rejects payloads without a Service entry', async () => {
    const { service, prismaProvider } = makeSyncService('ok');
    await expect(service.syncPermission([{ name: 'x.Y', type: 'Controller' }] as any)).rejects.toThrow(
      'missing its Service entry',
    );
    expect(prismaProvider.$transaction).not.toHaveBeenCalled();
  });
});
