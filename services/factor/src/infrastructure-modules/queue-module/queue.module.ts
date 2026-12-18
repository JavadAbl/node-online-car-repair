import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AppConfig, ConfigType } from 'src/common/config/config.type';
import {
  QUEUE_EVENT_CUSTOMER_CREATE,
  QUEUE_EVENT_CUSTOMER_UPDATE,
  QUEUE_EVENT_SERVICE_CREATE,
  QUEUE_EVENT_SERVICE_UPDATE,
} from './config/queue.config';
import { InboxJobProvider } from './job.provider';
// The event-box workers apply replicated rows through the domain event
// services (CustomerEventService/ServiceEventService live in FactorModule).
// FactorModule does not import QueueModule (its services get InboxJobProvider
// through this module's @Global() scope), so this is not a cycle.
import { FactorModule } from '../../factor-module/factor.module';
import {
  CustomerCreateWorker,
  CustomerUpdateWorker,
  ServiceCreateWorker,
  ServiceUpdateWorker,
} from './job-workers/event-box.workers';

@Global()
@Module({
  imports: [
    FactorModule,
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
    ),
  ],
  providers: [
    InboxJobProvider,
    CustomerCreateWorker,
    CustomerUpdateWorker,
    ServiceCreateWorker,
    ServiceUpdateWorker,
  ],
  exports: [InboxJobProvider],
})
export class QueueModule {}
