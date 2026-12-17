import { Injectable } from '@nestjs/common';
import { MailerService } from './mailer.service';
import {
  EmailVerificationPayload,
  EmailWelcomePayload,
} from './mailer.service';

@Injectable()
export class EmailService {
  constructor(private readonly mailer: MailerService) {}

  async sendVerificationEmail(payload: EmailVerificationPayload) {
    const { email, username, verificationCode } = payload;
    await this.mailer.sendTemplate(
      this.mailer.templatePath('verification-email.hbs'),
      { username, verificationCode, currentYear: new Date().getFullYear().toString() },
      { to: email, subject: 'Verification Code' },
    );
  }

  async sendWelcomeEmail(payload: EmailWelcomePayload) {
    const { email, username } = payload;
    await this.mailer.sendTemplate(
      this.mailer.templatePath('welcome-email.hbs'),
      { username, currentYear: new Date().getFullYear().toString() },
      { to: email, subject: 'Welcome' },
    );
  }
}
