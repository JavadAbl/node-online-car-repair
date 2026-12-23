import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { type FastifyRequest } from 'fastify';
import { Observable } from 'rxjs';
import { parseClaims } from '@car-repair/common';
import { type UserContext } from './user-context';

/**
 * Gateway-injected identity -> request.user (the legacy user-context.plugin
 * decorated request.user in an onRequest hook; the Nest counterpart is an
 * interceptor so controllers can rely on req.user exactly as before).
 */
@Injectable()
export class UserContextInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    // RMQ consumers are discovered as controllers (enableControllerDiscovery),
    // so this global interceptor also runs for RabbitMQ messages — there is
    // no HTTP request there (switchToHttp().getRequest() is undefined) and
    // no gateway-injected identity to parse. Skip non-HTTP contexts, same
    // check as the base auth guard.
    if (context.getType() !== 'http') return next.handle();

    const request = context.switchToHttp().getRequest<FastifyRequest & { user?: UserContext }>();

    const header = (key: string) => {
      const value = request.headers[key];
      return Array.isArray(value) ? value[0] : value;
    };

    request.user = {
      id: Number(header('x-user-id')),
      mobile: header('x-user-mobile') ?? '',
      role: header('x-user-role') ?? '',
      permissions: parseClaims(header('x-user-permissions')),
    };

    return next.handle();
  }
}
