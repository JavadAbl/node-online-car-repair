// gateway.module.ts — wires the per-service proxy onto the UNDERLYING
// fastify instance. The legacy code registered a scoped plugin per service
// (each with its own reply-from base); the Nest port does the same inside
// onModuleInit by building a fresh fastify plugin per service and calling
// the instance's register. Everything else (JWT verification, header
// stripping/injection, swagger proxy) is identical.
import { Injectable, Module, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type FastifyInstance } from 'fastify';
import replyFrom from '@fastify/reply-from';
import { AppConfig, ConfigType } from '../common/config/config.type';
import { buildServices } from './services';
import { JwtAuthService } from './jwt-auth.service';
import { ProxyController } from './proxy.controller';

@Injectable()
export class ProxyRegistrar implements OnModuleInit {
  private app!: FastifyInstance;

  constructor(
    private readonly configService: ConfigService<ConfigType>,
    private readonly jwtAuth: JwtAuthService,
  ) {}

  /** Called by main.ts with the raw fastify instance behind the adapter. */
  setFastify(app: FastifyInstance) {
    this.app = app;
  }

  onModuleInit() {
    if (!this.app) return; // unit-test context without the instance

    const services = buildServices(this.configService.getOrThrow<AppConfig>('app'));

    for (const [serviceName, baseUrl] of Object.entries(services)) {
      // Create a new context (scope) for this specific service — each scope
      // gets its own reply-from `base`.
      this.app.register(async (serviceInstance: any) => {
        await serviceInstance.register(replyFrom, { base: baseUrl, disableCache: true });

        // ---------------------------------------------------------
        // The main gateway routes (authenticated by default)
        // ---------------------------------------------------------
        serviceInstance.all(
          `/${serviceName}/*`,
          {
            // JWT gate; on failure verify() already sent the 401 reply —
            // returning it short-circuits the proxy handler.
            preValidation: async (request: any, reply: any) =>
              (await this.jwtAuth.verify(request, reply)) ? undefined : reply,
          },
          (request: any, reply: any) => {
            const wildcardValue = request.params['*'];
            const jwtPayload = request.user;

            return reply.from(wildcardValue, {
              rewriteRequestHeaders: (req: any, headers: any) => ({
                ...stripUserHeadersSafe(headers),
                ...identityHeadersSafe(jwtPayload, serviceName === 'vehicle-api'),
              }),

              onError: (_reply: any, error: any) => {
                // If the specific microservice instance is down, return a clean error
                console.error(`Proxy error to ${serviceName}: ${error?.error?.message}`);
                reply.code(503).send({ error: `${serviceName} is currently unavailable` });
              },
            });
          },
        );

        // Public routes (no JWT) — still strip any client-supplied identity headers.
        if (serviceName === 'auth-api') {
          const publicForward = (upstreamPath: string) => (request: any, reply: any) => {
            return reply.from(upstreamPath, {
              rewriteRequestHeaders: (req: any, headers: any) => stripUserHeadersSafe(headers),
            });
          };

          serviceInstance.post('/Auth-Api/Auth/SendOtp', publicForward('/Auth/SendOtp'));
          serviceInstance.post('/Auth-Api/Auth/SendOtp/', publicForward('/Auth/SendOtp'));

          serviceInstance.post('/Auth-Api/Auth/VerifyOtp', publicForward('/Auth/VerifyOtp'));
          serviceInstance.post('/Auth-Api/Auth/VerifyOtp/', publicForward('/Auth/VerifyOtp'));

          serviceInstance.post('/Auth-Api/Auth/Refresh', publicForward('/Auth/Refresh'));
          serviceInstance.post('/Auth-Api/Auth/Refresh/', publicForward('/Auth/Refresh'));
        }

        // ---------------------------------------------------------
        // The swagger proxy routes
        // ---------------------------------------------------------
        serviceInstance.get(`/api-docs/${serviceName}/swagger.json`, async (request: any, reply: any) => {
          try {
            const targetUrl = `${baseUrl}/json`;
            return await reply.from(targetUrl, {
              rewriteRequestHeaders: (req: any, headers: any) => ({
                ...stripUserHeadersSafe(headers),
              }),
              onError: (_r: any, error: any) => {
                console.error(`Failed to fetch ${serviceName} Swagger: ${error?.error?.message}`);
                reply.code(502).send({ error: `Service '${serviceName}' documentation unavailable` });
              },
            });
          } catch (err: any) {
            console.error(`Proxy error for ${serviceName}: ${err?.message}`);
            reply.code(500).send({ error: 'Documentation fetch failed' });
          }
        });
      });
    }
  }
}

// Local aliases so the closure above reads like the legacy routes.ts.
function stripUserHeadersSafe(headers: any) {
  const safe: Record<string, any> = { ...headers };
  delete safe['x-user-id'];
  delete safe['x-user-mobile'];
  delete safe['x-user-role'];
  delete safe['x-user-permissions'];
  return safe;
}

function identityHeadersSafe(jwtPayload: any, includeMobile = false): Record<string, string> {
  const permissions = Array.isArray(jwtPayload?.permissions)
    ? jwtPayload.permissions.filter((p: unknown): p is string => typeof p === 'string')
    : [];
  const headers: Record<string, string> = {
    'x-user-id': jwtPayload?.userId === undefined || jwtPayload?.userId === null ? '' : String(jwtPayload.userId),
    'x-user-role': jwtPayload?.role === undefined || jwtPayload?.role === null ? '' : String(jwtPayload.role),
    'x-user-permissions': JSON.stringify(permissions),
  };
  if (includeMobile && typeof jwtPayload?.mobile === 'string') {
    headers['x-user-mobile'] = jwtPayload.mobile;
  }
  return headers;
}

@Module({
  providers: [JwtAuthService, ProxyRegistrar, ProxyController],
  exports: [ProxyRegistrar],
})
export class GatewayModule {}
