import { Global, Module } from '@nestjs/common';
import { InboxEventRepository } from './Repositories/inbox-event.repository';

@Global()
@Module({
  imports: [],
  providers: [InboxEventRepository],
  exports: [InboxEventRepository],
})
export class EventBoxModule {}
