import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { isDev } from './common/config/app.config';
import { AppConfig, ConfigType } from './common/config/config.type';
import { AuthService } from './infrastructure-modules/auth-module/auth.service';
import { VehicleController } from './vehicle-module/vehicle.controller';
import { VehicleServiceController } from './vehicle-service-module/vehicle-service.controller';
import { PrismaProvider } from './infrastructure-modules/prisma-module/prisma.provider';

async function bootstrap() {
  // Legacy fastify options carried into the adapter: caseSensitive:false
  // (route casing) + ajv removeAdditional (strips unknown body fields — the
  // ValidationPipe's whitelist/forbidNonWhitelisted covers this in Nest).
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ caseSensitive: false, logger: false }),
  );

  // Publish this service's permission registry: derive from the controller
  // prototypes (the legacy index.ts built the same list from the collected
  // route definitions) and publish to auth.api-permission.sync + local mirror.
  const authService = app.get<AuthService>(AuthService);
  authService.addControllerPermissions(VehicleController);
  authService.addControllerPermissions(VehicleServiceController);
  await authService.setupPermissions();

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Swagger (dev only, like the legacy @fastify/swagger setup). The gateway
  // proxies GET /api-docs/<name>/swagger.json -> ${base}/json, so the JSON
  // document MUST be served at /json; the UI sits at /docs (legacy
  // routePrefix: "/").
  if (isDev) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Vehicle Microservice API')
      .setDescription('API documentation for the Vehicle Microservice')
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

  // Verify the database connection at boot (legacy startDatabase()) — fail
  // fast instead of erroring on the first query.
  const prisma = app.get<PrismaProvider>(PrismaProvider);
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
  console.log('Connected to database');

  // Bind the configured host explicitly (0.0.0.0 in docker) — fastify
  // defaults to localhost and would be unreachable from other containers.
  await app.listen(port, host);

  // Nest enables shutdown hooks only when asked; the legacy service closed
  // RMQ + queues on SIGINT/SIGTERM before exiting.
  app.enableShutdownHooks();
}
bootstrap();
