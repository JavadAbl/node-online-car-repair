import { ExecutionContext } from '@nestjs/common';
import { UserContextInterceptor } from './user-context.interceptor';

/**
 * Regression spec for the 2026-12-18 crash: with enableControllerDiscovery
 * the RMQ consumers are discovered as controllers, so this global
 * APP_INTERCEPTOR also runs for RabbitMQ message handlers. On that context
 * switchToHttp().getRequest() is undefined and the old code crashed with
 * "Cannot read properties of undefined (reading 'x-user-id')". The
 * interceptor must skip non-HTTP contexts instead.
 */
describe('UserContextInterceptor', () => {
  const interceptor = new UserContextInterceptor();

  const httpContext = (headers: Record<string, string | string[]>): ExecutionContext =>
    ({
      getType: () => 'http',
      switchToHttp: () => ({
        getRequest: () => ({ headers, user: undefined }),
      }),
    }) as unknown as ExecutionContext;

  const rmqContext = (): ExecutionContext =>
    ({
      // golevelup marks the context 'rmq'; getRequest() yields nothing
      getType: () => 'rmq',
      switchToHttp: () => ({ getRequest: () => undefined }),
    }) as unknown as ExecutionContext;

  it('decorates req.user from the gateway-injected headers on HTTP requests', () => {
    const request: any = {
      headers: {
        'x-user-id': '42',
        'x-user-role': 'Admin',
        'x-user-permissions': 'vehicle.read',
      },
      user: undefined,
    };
    const ctx = {
      getType: () => 'http',
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;

    interceptor.intercept(ctx, { handle: () => null } as any);

    expect(request.user).toBeDefined();
    expect(request.user.id).toBe(42);
    expect(request.user.role).toBe('Admin');
  });

  it('takes the first value when a header arrives as an array', () => {
    const request: any = {
      headers: { 'x-user-id': ['7'], 'x-user-role': ['Customer'], 'x-user-permissions': [] },
      user: undefined,
    };
    const ctx = {
      getType: () => 'http',
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;

    interceptor.intercept(ctx, { handle: () => null } as any);

    expect(request.user.id).toBe(7);
    expect(request.user.role).toBe('Customer');
  });

  it('does NOT crash on non-HTTP (RMQ consumer) contexts — regression for the boot crash', () => {
    expect(() => interceptor.intercept(rmqContext(), { handle: () => null } as any)).not.toThrow();
  });

  it('still passes the call through unchanged on non-HTTP contexts', () => {
    const handled: number[] = [];
    const obs = { handled: true } as any;
    const next = { handle: () => (handled.push(1), obs) } as any;

    const result = interceptor.intercept(rmqContext(), next);

    expect(result).toBe(obs);
    expect(handled).toHaveLength(1);
  });

  it('exposes a working header reader on HTTP contexts (sanity for httpContext helper)', () => {
    const ctx = httpContext({ 'x-user-id': '1' });
    expect((ctx as any).switchToHttp().getRequest().headers['x-user-id']).toBe('1');
  });
});
