import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { ConfigService } from '@nestjs/config';
import fastifyJwt from '@fastify/jwt';
import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { AppModule } from './app.module';
import { AppConfig, ConfigType } from './common/config/config.type';
import { ProxyRegistrar } from './gateway-module/gateway.module';
import { buildServices } from './gateway-module/services';

async function bootstrap() {
  // Legacy fastify options carried into the adapter: caseSensitive:false
  // (route casing for /Auth-Api/...), trailing slash NOT ignored (the legacy
  // code registers explicit "/.../" variants for the public routes).
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
    logger: false,
    routerOptions: { caseSensitive: false, ignoreTrailingSlash: false },
  }),
  );

  const configService = app.get<ConfigService<ConfigType>>(ConfigService);
  const appConfigValues = configService.getOrThrow<AppConfig>('app');

  // The gateway drives the underlying fastify instance directly for the
  // pieces Nest has no abstraction for (JWT verification decoration, proxy
  // plugins, swagger hub). Registration happens on the RAW instance, exactly
  // like the legacy index.ts — declaration merging supplies the typed
  // decorators (jwt, swagger, swaggerCSP).
  const instance = app.getHttpAdapter().getInstance() as any;
  const register = <T>(plugin: any, opts?: T) => instance.register(plugin, opts);

  await register(cors, { origin: '*', methods: '*' });

  // Multipart bodies are forwarded untouched (upload proxying).
  instance.addContentTypeParser('multipart/form-data', (request: any, payload: any, done: any) => {
    done(null, payload);
  });

  await register(fastifyJwt, { secret: appConfigValues.JWT_ACCESS_SECRET });

  // Swagger hub (legacy config 1:1) — the per-service dropdown fetches each
  // service's document through this gateway's /api-docs/<name>/swagger.json
  // proxy routes.
  await register(swagger, {
    openapi: {
      info: {
        title: 'API Gateway',
        description: 'Select a service from the dropdown above to view its API documentation',
        version: '1.0.0',
      },
    },
  });

  await register(swaggerUi, {
    routePrefix: '/',
    uiConfig: {
      // THIS POPULATES THE TOP-RIGHT DROPDOWN ("Definition List")
      urls: Object.entries(buildServices(appConfigValues)).map(([name]) => ({
        name: `${name.charAt(0).toUpperCase() + name.slice(1)} Service`,
        url: `/api-docs/${name}/swagger.json`,
      })),
      defaultModelsExpandDepth: -1, // Hide empty schemas
      defaultModelRendering: 'model',
      displayRequestDuration: true,
    },
    staticCSP: true,
  });

  // Register the per-service proxy (replaces the legacy gatewayRoutes):
  // authenticated wildcard + public pre-login forwards + swagger proxy.
  const registrar = app.get(ProxyRegistrar);
  registrar.setFastify(instance);

  const port = appConfigValues.HTTP_PORT;
  const host = appConfigValues.HTTP_HOST;
  await app.listen(port, host);
  console.log(`Gateway listening on ${host}:${port}`);

  app.enableShutdownHooks();
}
bootstrap();
