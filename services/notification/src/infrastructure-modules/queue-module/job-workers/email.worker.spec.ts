import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { resolve } from 'path';
import { cwd } from 'process';
import { VerificationEmailWorker, WelcomeEmailWorker } from './email.worker';
import { InboxEventRepository } from '../../event-box-module/Repositories/inbox-event.repository';
import { EmailService } from '../../email-module/email.service';
import { MailerService } from '../../email-module/mailer.service';

const makeEvent = (payload: object) => ({ id: 1, payload, queue: 'q' } as any);

describe('Email workers', () => {
  let verificationWorker: VerificationEmailWorker;
  let welcomeWorker: WelcomeEmailWorker;
  let inboxRep: { update: jest.Mock };
  let emailService: { sendVerificationEmail: jest.Mock; sendWelcomeEmail: jest.Mock };

  beforeEach(async () => {
    inboxRep = { update: jest.fn() };
    emailService = {
      sendVerificationEmail: jest.fn(),
      sendWelcomeEmail: jest.fn(),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        VerificationEmailWorker,
        WelcomeEmailWorker,
        { provide: InboxEventRepository, useValue: inboxRep },
        { provide: EmailService, useValue: emailService },
      ],
    }).compile();

    verificationWorker = moduleRef.get(VerificationEmailWorker);
    welcomeWorker = moduleRef.get(WelcomeEmailWorker);
  });

  it('verification: sends email and marks the inbox event Handled', async () => {
    await verificationWorker.handleEmailVerification({
      data: makeEvent({ email: 'a@b.c', username: 'u', verificationCode: '123' }),
    } as any);

    expect(emailService.sendVerificationEmail).toHaveBeenCalledWith({
      email: 'a@b.c',
      username: 'u',
      verificationCode: '123',
    });
    expect(inboxRep.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { status: 'Handled', handledAt: expect.any(Date) },
    });
  });

  it('verification: parses string payloads (Json column may arrive stringified)', async () => {
    await verificationWorker.handleEmailVerification({
      data: makeEvent(JSON.stringify({ email: 'a@b.c', username: 'u', verificationCode: '123' }) as any),
    } as any);

    expect(emailService.sendVerificationEmail).toHaveBeenCalledWith({
      email: 'a@b.c',
      username: 'u',
      verificationCode: '123',
    });
  });

  it('verification: marks the inbox event Error when sending fails', async () => {
    emailService.sendVerificationEmail.mockRejectedValue(new Error('SMTP down'));

    await verificationWorker.handleEmailVerification({
      data: makeEvent({ email: 'a@b.c' }),
    } as any);

    expect(inboxRep.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { status: 'Error' },
    });
  });

  it('welcome: sends email and marks the inbox event Handled', async () => {
    await welcomeWorker.handleEmailWelcome({
      data: makeEvent({ email: 'a@b.c', username: 'u' }),
    } as any);

    expect(emailService.sendWelcomeEmail).toHaveBeenCalledWith({ email: 'a@b.c', username: 'u' });
    expect(inboxRep.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { status: 'Handled', handledAt: expect.any(Date) },
    });
  });
});

describe('MailerService', () => {
  const config = { getOrThrow: () => ({ MAIL_HOST: 'localhost', MAIL_PORT: 1025, MAIL_USER: '', MAIL_PASSWORD: '' }) };

  it('templatePath resolves from cwd/handlebars like the legacy service', async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        MailerService,
        { provide: ConfigService, useValue: config },
      ],
    }).compile();
    const mailer = moduleRef.get(MailerService);

    expect(mailer.templatePath('welcome-email.hbs')).toBe(resolve(cwd(), 'handlebars', 'welcome-email.hbs'));
  });
});
