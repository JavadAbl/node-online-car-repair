import { RabbitMQModule } from '@golevelup/nestjs-rabbitmq';
import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AppConfig, ConfigType } from 'src/common/config/config.type';
import {
  RMQ_QUEUE_EMAIL_VERIFICATION,
  RMQ_QUEUE_EMAIL_WELCOME,
} from './config/rmq.config';
import { RabbitMQEventConsumer } from './consumers/rmq-event.consumer';

@Global()
@Module({
  imports: [
    RabbitMQModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService<ConfigType>) => ({
        uri: config.get<AppConfig>('app')!.RABBITMQ_URL,
        // No exchanges declared: both queues live on the default exchange,
        // exactly like the legacy rmqSetup() (assertQueue durable only).
        queues: [
          { name: RMQ_QUEUE_EMAIL_VERIFICATION, durable: true },
          { name: RMQ_QUEUE_EMAIL_WELCOME, durable: true },
        ],
        connectionInitOptions: { wait: true },
        channels: {
          main: { prefetchCount: 10, default: true },
        },
        enableControllerDiscovery: true,
      }),
    }),
  ],
  providers: [RabbitMQEventConsumer],
  exports: [RabbitMQModule],
})
export class RmqModule {}
