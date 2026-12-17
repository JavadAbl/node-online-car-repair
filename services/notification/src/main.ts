import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';
import { AppConfig, ConfigType } from './common/config/config.type';
import { PrismaProvider } from './infrastructure-modules/prisma-module/prisma.provider';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const configService = app.get<ConfigService<ConfigType>>(ConfigService);
  const port = configService.get<AppConfig>('app')!.HTTP_PORT;
  const host = configService.get<AppConfig>('app')!.HTTP_HOST;

  // Verify the database connection at boot (legacy startDatabase() did
  // $connect + SELECT 1) — fail fast instead of erroring on first inbox read.
  const prisma = app.get<PrismaProvider>(PrismaProvider);
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
  console.log('Connected to database');

  // Bind the configured host explicitly (0.0.0.0 in docker) instead of
  // relying on Express's 0.0.0.0 default — the Fastify-based services must
  // pass it (fastify defaults to localhost and would be unreachable from
  // other containers), so keep every service consistent and explicit.
  await app.listen(port, host);

  // Nest enables shutdown hooks only when asked; the legacy service closed
  // RabbitMQ and the queues on SIGINT/SIGTERM before exiting.
  app.enableShutdownHooks();
}
bootstrap();
