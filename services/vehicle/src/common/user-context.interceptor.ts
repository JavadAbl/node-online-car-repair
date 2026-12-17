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
    const request = context.switchToHttp().getRequest<FastifyRequest & { user?: UserContext }>();

    const header = (key: string) => {
      const value = request.headers[key];
      return Array.isArray(value) ? value[0] : value;
    };

    request.user = {
      id: Number(header('x-user-id')),
      role: header('x-user-role') ?? '',
      permissions: parseClaims(header('x-user-permissions')),
    };

    return next.handle();
  }
}
