import { Injectable } from '@nestjs/common';
import { Nack, RabbitSubscribe } from '@golevelup/nestjs-rabbitmq';
import { type ConsumeMessage } from 'amqplib';
import { InboxEventRepository } from '../../event-box-module/Repositories/inbox-event.repository';
import {
  RMQ_QUEUE_EMAIL_VERIFICATION,
  RMQ_QUEUE_EMAIL_WELCOME,
} from '../config/rmq.config';

/**
 * Inbox relay consumer: persists every consumed RMQ message as a PENDING
 * InboxEvent row (the legacy behavior — payload JSON, queue name, producer
 * app id). The cron sweep later moves rows into Bull jobs; this decoupling
 * is the durability story (acking RMQ before the DB write would lose events
 * on crash).
 *
 * Both queues live on the DEFAULT exchange (no app_exchange binding —
 * the legacy service asserted them with assertQueue only and producers
 * publish directly to the queue name).
 */
@Injectable()
export class RabbitMQEventConsumer {
  constructor(private readonly inboxRep: InboxEventRepository) {}

  @RabbitSubscribe({
    queue: RMQ_QUEUE_EMAIL_VERIFICATION,
    queueOptions: { durable: true },
    createQueueIfNotExists: true,
  })
  async handleEmailVerification(payload: unknown, msg: ConsumeMessage) {
    try {
      await this.inboxRep.create({
        data: {
          payload: payload as object,
          queue: RMQ_QUEUE_EMAIL_VERIFICATION,
          serviceName: msg.properties.appId ?? 'unknown',
        },
      });
    } catch (err) {
      console.error(err);
      return new Nack(false);
    }
  }

  @RabbitSubscribe({
    queue: RMQ_QUEUE_EMAIL_WELCOME,
    queueOptions: { durable: true },
    createQueueIfNotExists: true,
  })
  async handleEmailWelcome(payload: unknown, msg: ConsumeMessage) {
    try {
      await this.inboxRep.create({
        data: {
          payload: payload as object,
          queue: RMQ_QUEUE_EMAIL_WELCOME,
          serviceName: msg.properties.appId ?? 'unknown',
        },
      });
    } catch (err) {
      console.error(err);
      return new Nack(false);
    }
  }
}
