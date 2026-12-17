// jwt-auth.service.ts — the legacy `app.decorate("auth", ...)` preValidation
// guard, expressed as an injectable: verify the access JWT via @fastify/jwt
// (registered on the underlying fastify instance in main.ts) and reply 401
// with the same { error, message } shape on failure.
import { Injectable } from '@nestjs/common';
import { type FastifyReply, type FastifyRequest } from 'fastify';

@Injectable()
export class JwtAuthService {
  async verify(request: FastifyRequest, reply: FastifyReply): Promise<boolean> {
    try {
      await (request as any).jwtVerify();
      return true;
    } catch (err: any) {
      reply.code(401).send({ error: 'Unauthorized', message: err?.message ?? 'Invalid token' });
      return false;
    }
  }
}
