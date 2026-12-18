import { RabbitMQModule } from '@golevelup/nestjs-rabbitmq';
import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AppConfig, ConfigType } from 'src/common/config/config.type';
import {
  RMQ_EXCHANGE,
  RMQ_Q_CUSTOMER_CREATE,
  RMQ_Q_CUSTOMER_UPDATE,
  RMQ_Q_SERVICE_CREATE,
  RMQ_Q_SERVICE_UPDATE,
} from './config/rmq.config';
import { generateQueueRetryConfig } from './rmq.utils';
import { RabbitMQPublisher } from './rmq-publisher.service';
import { RabbitMQEventConsumer } from './consumers/rmq-event.consumer';
import { FactorRpcServer } from './consumers/factor-rpc.server';
// FactorRpcServer answers the factor.create RPC and needs FactorService.
// FactorModule does NOT import RmqModule (its services get the publisher
// through this module's @Global() scope), so importing it here creates no
// cycle.
import { FactorModule } from '../../factor-module/factor.module';

@Global()
@Module({
  imports: [
    FactorModule,
    RabbitMQModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService<ConfigType>) => ({
        uri: config.get<AppConfig>('app')!.RABBITMQ_URL,
        exchanges: [{ name: RMQ_EXCHANGE, type: 'direct', createExchangeIfNotExists: true }],
        queues: [
          generateQueueRetryConfig(RMQ_Q_CUSTOMER_CREATE),
          generateQueueRetryConfig(RMQ_Q_CUSTOMER_UPDATE),
          generateQueueRetryConfig(RMQ_Q_SERVICE_CREATE),
          generateQueueRetryConfig(RMQ_Q_SERVICE_UPDATE),
        ],
        connectionInitOptions: { wait: true },

        channels: {
          main: { prefetchCount: 10, default: true },
          [RMQ_Q_CUSTOMER_CREATE]: { prefetchCount: 10, default: false },
          [RMQ_Q_CUSTOMER_UPDATE]: { prefetchCount: 10, default: false },
          [RMQ_Q_SERVICE_CREATE]: { prefetchCount: 10, default: false },
          [RMQ_Q_SERVICE_UPDATE]: { prefetchCount: 10, default: false },
        },

        enableControllerDiscovery: true,
      }),
    }),
  ],
  providers: [RabbitMQPublisher, RabbitMQEventConsumer, FactorRpcServer],
  exports: [RabbitMQPublisher, RabbitMQModule],
})
export class RmqModule {}
