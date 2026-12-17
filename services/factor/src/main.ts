import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppConfig, ConfigType } from './common/config/config.type';
import { AuthService } from './infrastructure-modules/auth-module/auth.service';
import { FactorController } from './factor-module/factor.controller';
import { PaymentController } from './factor-module/payment-module/payment.controller';
import { PrismaProvider } from './infrastructure-modules/prisma-module/prisma.provider';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Publish this service's permission registry into the auth service's
  // global catalog — derived from the controller prototypes, so the
  // controller+handler names ARE the permission registry. Order matters:
  // this must match the legacy derivePermissionList output byte-for-byte.
  const authService = app.get<AuthService>(AuthService);
  authService.addControllerPermissions(FactorController);
  authService.addControllerPermissions(PaymentController);
  await authService.setupPermissions();

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      // Legacy use-validate returned 400 with a flat message for Zod issues;
      // Nest's ValidationPipe errors are close enough for the client (which
      // only checks non-2xx + message field).
    }),
  );

  const configService = app.get<ConfigService<ConfigType>>(ConfigService);
  const port = configService.get<AppConfig>('app')!.HTTP_PORT;
  const host = configService.get<AppConfig>('app')!.HTTP_HOST;

  // Verify the database connection at boot (legacy startDatabase()) — fail
  // fast instead of erroring on the first query.
  const prisma = app.get<PrismaProvider>(PrismaProvider);
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
  console.log('Connected to database');

  // Bind the configured host explicitly (0.0.0.0 in docker) instead of
  // relying on Express's 0.0.0.0 default — keep every service consistent.
  await app.listen(port, host);

  // Nest enables shutdown hooks only when asked; the legacy service closed
  // RMQ + queues on SIGINT/SIGTERM before exiting.
  app.enableShutdownHooks();
}
bootstrap();
