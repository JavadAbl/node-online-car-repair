import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AppConfig, ConfigType } from 'src/common/config/config.type';
import {
  QUEUE_EVENT_CUSTOMER_CREATE,
  QUEUE_EVENT_CUSTOMER_UPDATE,
  QUEUE_EVENT_ROLE_PERMISSION_CREATE,
  QUEUE_EVENT_ROLE_PERMISSION_DELETE,
  QUEUE_EVENT_SERVICE_CREATE,
  QUEUE_EVENT_SERVICE_UPDATE,
  QUEUE_EVENT_TECHNICIAN_CREATE,
  QUEUE_EVENT_TECHNICIAN_UPDATE,
} from './config/queue.config';
import { InboxJobProvider } from './job.provider';
import {
  CustomerCreateWorker,
  CustomerUpdateWorker,
  RolePermissionCreateWorker,
  RolePermissionDeleteWorker,
  ServiceCreateWorker,
  ServiceUpdateWorker,
  TechnicianCreateWorker,
  TechnicianUpdateWorker,
} from './job-workers/event-box.workers';

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService<ConfigType>) => {
        const appConfig = config.get<AppConfig>('app')!;
        return {
          redis: {
            host: appConfig.REDIS_HOST,
            port: appConfig.REDIS_PORT,
            password: appConfig.REDIS_PASSWORD,
          },
        };
      },
    }),
    BullModule.registerQueue(
      { name: QUEUE_EVENT_CUSTOMER_CREATE },
      { name: QUEUE_EVENT_CUSTOMER_UPDATE },
      { name: QUEUE_EVENT_SERVICE_CREATE },
      { name: QUEUE_EVENT_SERVICE_UPDATE },
      { name: QUEUE_EVENT_TECHNICIAN_CREATE },
      { name: QUEUE_EVENT_TECHNICIAN_UPDATE },
      { name: QUEUE_EVENT_ROLE_PERMISSION_CREATE },
      { name: QUEUE_EVENT_ROLE_PERMISSION_DELETE },
    ),
  ],
  providers: [
    InboxJobProvider,
    CustomerCreateWorker,
    CustomerUpdateWorker,
    ServiceCreateWorker,
    ServiceUpdateWorker,
    TechnicianCreateWorker,
    TechnicianUpdateWorker,
    RolePermissionCreateWorker,
    RolePermissionDeleteWorker,
  ],
  exports: [InboxJobProvider],
})
export class QueueModule {}
