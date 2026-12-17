import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { appConfig, configValidationSchema } from './common/config/app.config';
import { PrismaModule } from './infrastructure-modules/prisma-module/prisma.module';
import { RmqModule } from './infrastructure-modules/rmq-module/rmq.module';
import { QueueModule } from './infrastructure-modules/queue-module/queue.module';
import { CronModule } from './infrastructure-modules/cron-module/cron.module';
import { EventBoxModule } from './infrastructure-modules/event-box-module/event-box.module';
import { EmailModule } from './infrastructure-modules/email-module/email.module';
import { NotificationModule } from './notification-module/notification.module';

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
    EmailModule,
    NotificationModule,
  ],
  providers: [],
})
export class AppModule {}
