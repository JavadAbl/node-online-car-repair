import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { appConfig, configValidationSchema } from './common/config/app.config';
import { PrismaModule } from './infrastructure-modules/prisma-module/prisma.module';
import { EventBoxModule } from './infrastructure-modules/event-box-module/event-box.module';
import { RmqModule } from './infrastructure-modules/rmq-module/rmq.module';
import { CacheModule } from './infrastructure-modules/cache-module/cache.module';
import { CronModule } from './infrastructure-modules/cron-module/cron.module';
import { AuthModule } from './auth-module/auth.module';
import { AuthGuard } from './common/guards/auth.guard';
import { UserContextInterceptor } from './common/user-context.interceptor';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig],
      validationSchema: configValidationSchema,
      validationOptions: {
        allowUnknown: true, // Allows variables not defined in schema
        abortEarly: true, // Stops validation on the first error
      },
    }),
    PrismaModule,
    EventBoxModule,
    RmqModule,
    CacheModule,
    CronModule,
    AuthModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_INTERCEPTOR, useClass: UserContextInterceptor },
  ],
})
export class AppModule {}
