import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AppConfig, ConfigType } from 'src/common/config/config.type';
import { QUEUE_EMAIL_VERIFICATION, QUEUE_EMAIL_WELCOME } from './config/queue.config';
import { EmailJobProvider } from './job.provider';
import { VerificationEmailWorker, WelcomeEmailWorker } from './job-workers/email.worker';
import { EmailModule } from '../email-module/email.module';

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
    BullModule.registerQueue({ name: QUEUE_EMAIL_VERIFICATION }, { name: QUEUE_EMAIL_WELCOME }),
    EmailModule,
  ],
  providers: [EmailJobProvider, VerificationEmailWorker, WelcomeEmailWorker],
  exports: [EmailJobProvider],
})
export class QueueModule {}
