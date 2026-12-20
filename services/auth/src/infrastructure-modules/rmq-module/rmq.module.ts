import { RabbitMQModule } from '@golevelup/nestjs-rabbitmq';
import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AppConfig, ConfigType } from 'src/common/config/config.type';
import {
  RMQ_EXCHANGE,
  RMQ_Q_PERMISSION_SYNC,
  RMQ_Q_TECHNICIAN_USER_CREATE,
} from './config/rmq.config';
import { generateQueueRetryConfig } from './rmq.utils';
import { RabbitMQPublisher } from './rmq-publisher.service';
import { PermissionSyncConsumer } from './consumers/permission-sync.consumer';
import { TechnicianUserCreateConsumer } from './consumers/technician-user-create.consumer';
// PermissionSyncConsumer applies the global catalog payloads and needs
// AuthService. AuthModule does NOT import RmqModule (its services get the
// publisher through this module's @Global() scope), so importing it here
// creates no cycle.
import { AuthModule } from '../../auth-module/auth.module';

@Global()
@Module({
  imports: [
    AuthModule,
    RabbitMQModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService<ConfigType>) => ({
        uri: config.get<AppConfig>('app')!.RABBITMQ_URL,
        exchanges: [{ name: RMQ_EXCHANGE, type: 'direct', createExchangeIfNotExists: true }],
        queues: [
          generateQueueRetryConfig(RMQ_Q_PERMISSION_SYNC),
          generateQueueRetryConfig(RMQ_Q_TECHNICIAN_USER_CREATE),
        ],
        connectionInitOptions: { wait: true },

        channels: {
          main: { prefetchCount: 10, default: true },
          // One message at a time: every syncPermission payload deletes +
          // upserts rows in the SAME PermissionReference catalog, so
          // concurrent handlers deadlock on MariaDB's range locks
          // (P2034 write conflict). Syncs are idempotent and rare (boot
          // time only) — serialize instead of racing.
          [RMQ_Q_PERMISSION_SYNC]: { prefetchCount: 1, default: false },
          [RMQ_Q_TECHNICIAN_USER_CREATE]: { prefetchCount: 1, default: false },
        },

        enableControllerDiscovery: true,
      }),
    }),
  ],
  providers: [RabbitMQPublisher, PermissionSyncConsumer, TechnicianUserCreateConsumer],
  exports: [RabbitMQPublisher, RabbitMQModule],
})
export class RmqModule {}
