import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { isDev } from './common/config/app.config';
import { AppConfig, ConfigType } from './common/config/config.type';
import { AuthService } from './auth-module/auth.service';
import { SeedService } from './auth-module/seed.service';
import { AuthController } from './auth-module/auth.controller';
import { UserController } from './user-module/user.controller';
import { PrismaProvider } from './infrastructure-modules/prisma-module/prisma.provider';
import { derivePermissionList } from './common/guards/auth.utils';
import { generateActionPermissionName } from './common/guards/auth.utils';

/** Collect this service's action permissions from the controller prototypes. */
function collectRoutePermissions(): string[] {
  const permissions: string[] = [];
  for (const controller of [AuthController, UserController]) {
    Object.getOwnPropertyNames(controller.prototype)
      .filter((name) => name !== 'constructor' && typeof controller.prototype[name] === 'function')
      .forEach((method) => permissions.push(generateActionPermissionName(controller.name, method)));
  }
  return permissions;
}

async function bootstrap() {
  // Legacy fastify options carried into the adapter: caseSensitive:false +
  // ignoreTrailingSlash:true (both required by the client's /Auth/... casing).
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ caseSensitive: false, ignoreTrailingSlash: true, logger: false }),
  );

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Swagger (dev only, like the legacy @fastify/swagger setup; registered
  // before the guard so docs stay exempt). The gateway proxies
  // /api-docs/<name>/swagger.json -> ${base}/json.
  if (isDev()) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Auth Microservice API')
      .setDescription('API documentation for the Auth Microservice')
      .setVersion('1.0.0')
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, document, {
      jsonDocumentUrl: 'json',
      swaggerOptions: { persistAuthorization: true },
    });
  }

  const configService = app.get<ConfigService<ConfigType>>(ConfigService);
  const port = configService.get<AppConfig>('app')!.HTTP_PORT;
  const host = configService.get<AppConfig>('app')!.HTTP_HOST;

  // Verify the database connection at boot (legacy startDatabase()).
  const prisma = app.get<PrismaProvider>(PrismaProvider);
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
  console.log('Connected to database');

  // Publish this service's own route permissions into the global catalog
  // through the standard permission-sync flow (collected from the
  // controller prototypes, same list the legacy guard plugin collected
  // from route definitions). Failure is fatal, like the legacy index.ts.
  const authService = app.get<AuthService>(AuthService);
  try {
    await authService.publishOwnPermissions(derivePermissionList('auth', collectRoutePermissions()));
  } catch (error: any) {
    console.error(error?.message, error);
    process.exit(1);
  }

  // Bootstrap admin (SEED_ADMIN_MOBILE; skipped when unset). Best-effort:
  // a failed seed must not take down login for everyone — the error is
  // logged loudly instead, and the next restart retries.
  const seedService = app.get<SeedService>(SeedService);
  try {
    await seedService.seedAdminUser();
  } catch (error: any) {
    console.error('[seed] admin seed failed:', error?.message ?? error);
  }

  // Bind the configured host explicitly (0.0.0.0 in docker) — fastify
  // defaults to localhost and would be unreachable from other containers.
  await app.listen(port, host);

  // Nest enables shutdown hooks only when asked; the legacy service closed
  // RMQ + Redis on SIGINT/SIGTERM before exiting.
  app.enableShutdownHooks();
}
bootstrap();
