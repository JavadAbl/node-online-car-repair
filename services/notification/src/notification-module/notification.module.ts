import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';

// The notification service is a pure worker (RMQ inbox -> Bull -> email);
// the only HTTP surface is the public /health probe.
@Module({
  controllers: [HealthController],
  providers: [],
})
export class NotificationModule {}
