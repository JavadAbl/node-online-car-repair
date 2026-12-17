// proxy.controller.ts — per-service proxy routes, ported from the legacy
// routes.ts serviceProxyPlugin. The handlers drive the UNDERLYING fastify
// instance directly (reply.from), because Nest's HTTP abstractions do not
// model proxying; the @Controller decorators exist so the route surface is
// visible to Nest, and the wildcard handlers are registered on the raw
// instance inside the module's onModuleInit (see gateway.module.ts).
import { Controller, Get } from '@nestjs/common';
import { type FastifyReply, type FastifyRequest } from 'fastify';
import { ConfigService } from '@nestjs/config';
import { AppConfig, ConfigType } from '../common/config/config.type';
import { JwtAuthService } from './jwt-auth.service';
import { buildServices } from './services';
import { identityHeaders, stripUserHeaders } from './gateway.utils';

@Controller()
export class ProxyController {
  private readonly services: Record<string, string>;

  constructor(
    configService: ConfigService<ConfigType>,
    private readonly jwtAuth: JwtAuthService,
  ) {
    this.services = buildServices(configService.getOrThrow<AppConfig>('app'));
  }

  /** The authenticated wildcard: /<service-name>/* -> upstream, JWT-gated. */
  proxyAuthenticated(request: FastifyRequest, reply: FastifyReply, serviceName: string) {
    const wildcardValue = (request.params as any)['*'];
    const jwtPayload = (request as any).user;

    return (reply as any).from(wildcardValue, {
      rewriteRequestHeaders: (req: any, headers: any) => ({
        ...stripUserHeaders(headers),
        ...identityHeaders(jwtPayload),
      }),

      onError: (_reply: any, error: any) => {
        // If the specific microservice instance is down, return a clean error
        console.error(`Proxy error to ${serviceName}: ${error?.error?.message ?? error?.message}`);
        reply.code(503).send({ error: `${serviceName} is currently unavailable` });
      },
    });
  }

  /** Public forwarder for the pre-login routes (no JWT, identity headers stripped). */
  proxyPublic(request: FastifyRequest, reply: FastifyReply, upstreamPath: string) {
    return (reply as any).from(upstreamPath, {
      rewriteRequestHeaders: (req: any, headers: any) => stripUserHeaders(headers),
    });
  }

  /** Swagger JSON proxy: /api-docs/<name>/swagger.json -> <base>/json. */
  async proxySwagger(request: FastifyRequest, reply: FastifyReply, serviceName: string) {
    const baseUrl = this.services[serviceName];
    try {
      const targetUrl = `${baseUrl}/json`;
      return await (reply as any).from(targetUrl, {
        rewriteRequestHeaders: (req: any, headers: any) => ({
          ...stripUserHeaders(headers),
        }),
        onError: (_reply: any, error: any) => {
          console.error(`Failed to fetch ${serviceName} Swagger: ${error?.error?.message}`);
          reply.code(502).send({ error: `Service '${serviceName}' documentation unavailable` });
        },
      });
    } catch (err: any) {
      console.error(`Proxy error for ${serviceName}: ${err?.message}`);
      reply.code(500).send({ error: 'Documentation fetch failed' });
    }
  }

  // Nest-visible stubs are not used for routing — the module registers the
  // wildcard handlers on the raw fastify instance (per-service scope, so
  // each gets its own reply-from base). These decorators document intent.

  @Get('health')
  health(): { status: string; timestamp: string } {
    return { status: 'OK', timestamp: new Date().toISOString() };
  }
}
