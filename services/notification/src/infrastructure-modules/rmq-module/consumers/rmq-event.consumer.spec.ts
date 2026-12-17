import { Test } from '@nestjs/testing';
import { RabbitMQEventConsumer } from './rmq-event.consumer';
import { InboxEventRepository } from '../../event-box-module/Repositories/inbox-event.repository';
import {
  RMQ_QUEUE_EMAIL_VERIFICATION,
  RMQ_QUEUE_EMAIL_WELCOME,
} from '../config/rmq.config';

const makeMsg = (appId?: string) => ({ properties: { appId } } as any);

describe('RabbitMQEventConsumer', () => {
  let consumer: RabbitMQEventConsumer;
  let inboxRep: { create: jest.Mock };

  beforeEach(async () => {
    inboxRep = { create: jest.fn() };

    const moduleRef = await Test.createTestingModule({
      providers: [
        RabbitMQEventConsumer,
        { provide: InboxEventRepository, useValue: inboxRep },
      ],
    }).compile();

    consumer = moduleRef.get(RabbitMQEventConsumer);
  });

  it('persists verification messages as PENDING inbox rows with queue + producer', async () => {
    await consumer.handleEmailVerification({ email: 'a@b.c' }, makeMsg('auth.api'));

    expect(inboxRep.create).toHaveBeenCalledWith({
      data: {
        payload: { email: 'a@b.c' },
        queue: RMQ_QUEUE_EMAIL_VERIFICATION,
        serviceName: 'auth.api',
      },
    });
  });

  it('persists welcome messages on the welcome queue', async () => {
    await consumer.handleEmailWelcome({ email: 'a@b.c', username: 'u' }, makeMsg('auth.api'));

    expect(inboxRep.create).toHaveBeenCalledWith({
      data: {
        payload: { email: 'a@b.c', username: 'u' },
        queue: RMQ_QUEUE_EMAIL_WELCOME,
        serviceName: 'auth.api',
      },
    });
  });

  it('falls back to "unknown" when the producer app id is missing', async () => {
    await consumer.handleEmailVerification({ x: 1 }, makeMsg(undefined));

    expect(inboxRep.create).toHaveBeenCalledWith({
      data: {
        payload: { x: 1 },
        queue: RMQ_QUEUE_EMAIL_VERIFICATION,
        serviceName: 'unknown',
      },
    });
  });

  it('queue names stay on the contract (default exchange, durable)', () => {
    expect(RMQ_QUEUE_EMAIL_VERIFICATION).toBe('notification_email_verification');
    expect(RMQ_QUEUE_EMAIL_WELCOME).toBe('notification_email_welcome');
  });
});
