import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { appConfig, configValidationSchema } from './common/config/app.config';
import { PrismaModule } from './infrastructure-modules/prisma-module/prisma.module';
import { RmqModule } from './infrastructure-modules/rmq-module/rmq.module';
import { QueueModule } from './infrastructure-modules/queue-module/queue.module';
import { CronModule } from './infrastructure-modules/cron-module/cron.module';
import { EventBoxModule } from './infrastructure-modules/event-box-module/event-box.module';
import { AuthModule } from './infrastructure-modules/auth-module/auth.module';
import { VehicleModule } from './vehicle-module/vehicle.module';
import { VehicleServiceModule } from './vehicle-service-module/vehicle-service.module';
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
    RmqModule,
    QueueModule,
    CronModule,
    EventBoxModule,
    AuthModule,
    VehicleModule,
    VehicleServiceModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_INTERCEPTOR, useClass: UserContextInterceptor },
  ],
})
export class AppModule {}
