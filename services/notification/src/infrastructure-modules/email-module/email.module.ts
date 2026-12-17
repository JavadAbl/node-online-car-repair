import { Global, Module } from '@nestjs/common';
import { MailerService } from './mailer.service';
import { EmailService } from './email.service';

@Global()
@Module({
  providers: [MailerService, EmailService],
  exports: [MailerService, EmailService],
})
export class EmailModule {}
