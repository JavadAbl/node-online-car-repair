import nodemailer, { SendMailOptions, SentMessageInfo, Transporter } from 'nodemailer';
import { readFile } from 'fs/promises';
import Handlebars from 'handlebars';
import { Injectable } from '@nestjs/common';
import { resolve } from 'path';
import { cwd } from 'process';
import { AppConfig, ConfigType } from 'src/common/config/config.type';
import { ConfigService } from '@nestjs/config';

export type EmailVerificationPayload = { email: string; username: string; verificationCode: string };
export type EmailWelcomePayload = { email: string; username: string };

@Injectable()
export class MailerService {
  private readonly transporter: Transporter;

  constructor(configService: ConfigService<ConfigType>) {
    const config = configService.getOrThrow<AppConfig>('app');

    this.transporter = nodemailer.createTransport({
      host: config.MAIL_HOST,
      port: config.MAIL_PORT,
      secure: false,
      auth: { user: config.MAIL_USER, pass: config.MAIL_PASSWORD },
      tls: { rejectUnauthorized: false },
    });
  }

  /** Send a plain email (text, html, attachments, etc.). */
  async send(options: SendMailOptions): Promise<SentMessageInfo> {
    if (!options.to || !options.subject) {
      throw new Error('`to` and `subject` are required fields');
    }

    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await this.transporter.sendMail(options);
      } catch (err) {
        if (attempt === maxAttempts) throw err;
        // Exponential backoff: 200ms → 400ms → 800ms
        const delay = 2 ** attempt * 100;
        await new Promise((res) => setTimeout(res, delay));
      }
    }
    // Unreachable – TypeScript needs a return
    throw new Error('Unexpected failure in send()');
  }

  /** Render a Handlebars template and send the result as HTML. */
  async sendTemplate(
    templatePath: string,
    context: Record<string, unknown>,
    baseOptions: Omit<SendMailOptions, 'html' | 'text'>,
  ): Promise<SentMessageInfo> {
    const source = await readFile(templatePath, 'utf8');
    const compiled = Handlebars.compile(source)(context);
    return this.send({ ...baseOptions, html: compiled });
  }

  /** Templates live in <service root>/handlebars (resolved from cwd at runtime,
   * same as the legacy service: resolve(cwd(), "handlebars", ...)). */
  templatePath(name: 'verification-email.hbs' | 'welcome-email.hbs'): string {
    return resolve(cwd(), 'handlebars', name);
  }
}
