import { RabbitMQModule } from '@golevelup/nestjs-rabbitmq';
import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AppConfig, ConfigType } from 'src/common/config/config.type';
import {
  RMQ_EXCHANGE,
  RMQ_Q_AUTH_ROLE_PERMISSION_CREATE,
  RMQ_Q_AUTH_ROLE_PERMISSION_DELETE,
  RMQ_Q_CUSTOMER_CREATE,
  RMQ_Q_CUSTOMER_UPDATE,
  RMQ_Q_SERVICE_CREATE,
  RMQ_Q_SERVICE_UPDATE,
  RMQ_Q_TECHNICIAN_CREATE,
  RMQ_Q_TECHNICIAN_UPDATE,
} from './config/rmq.config';
import { generateQueueRetryConfig } from './rmq.utils';
import { RabbitMQPublisher } from './rmq-publisher.service';
import { RabbitMQEventConsumer } from './consumers/rmq-event.consumer';
import { FactorRpcClient } from './factor-rpc.client';

const CONSUME_QUEUES = [
  RMQ_Q_CUSTOMER_CREATE,
  RMQ_Q_CUSTOMER_UPDATE,
  RMQ_Q_SERVICE_CREATE,
  RMQ_Q_SERVICE_UPDATE,
  RMQ_Q_TECHNICIAN_CREATE,
  RMQ_Q_TECHNICIAN_UPDATE,
  RMQ_Q_AUTH_ROLE_PERMISSION_CREATE,
  RMQ_Q_AUTH_ROLE_PERMISSION_DELETE,
];

@Global()
@Module({
  imports: [
    RabbitMQModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService<ConfigType>) => ({
        uri: config.get<AppConfig>('app')!.RABBITMQ_URL,
        exchanges: [{ name: RMQ_EXCHANGE, type: 'direct', createExchangeIfNotExists: true }],
        queues: CONSUME_QUEUES.map((queue) => generateQueueRetryConfig(queue)),
        connectionInitOptions: { wait: true },

        channels: {
          main: { prefetchCount: 10, default: true },
          ...Object.fromEntries(CONSUME_QUEUES.map((queue) => [queue, { prefetchCount: 10, default: false }])),
        },

        enableControllerDiscovery: true,
      }),
    }),
  ],
  providers: [RabbitMQPublisher, RabbitMQEventConsumer, FactorRpcClient],
  exports: [RabbitMQPublisher, FactorRpcClient, RabbitMQModule],
})
export class RmqModule {}
