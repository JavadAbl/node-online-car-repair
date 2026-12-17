import { Global, Module } from '@nestjs/common';
import { InboxEventRepository, OutboxEventRepository } from './Repositories/event-box.repositories';

@Global()
@Module({
  imports: [],
  providers: [InboxEventRepository, OutboxEventRepository],
  exports: [InboxEventRepository, OutboxEventRepository],
})
export class EventBoxModule {}
