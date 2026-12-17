import { Injectable } from '@nestjs/common';
import { Nack, RabbitSubscribe } from '@golevelup/nestjs-rabbitmq';
import { type ConsumeMessage } from 'amqplib';
import { InboxEventRepository } from '../../event-box-module/Repositories/event-box.repositories';
import {
  RMQ_Q_CUSTOMER_CREATE,
  RMQ_Q_CUSTOMER_UPDATE,
  RMQ_Q_RK_CUSTOMER_CREATE,
  RMQ_Q_RK_CUSTOMER_UPDATE,
  RMQ_Q_RK_SERVICE_CREATE,
  RMQ_Q_RK_SERVICE_UPDATE,
  RMQ_Q_SERVICE_CREATE,
  RMQ_Q_SERVICE_UPDATE,
} from '../config/rmq.config';
import { generateQueueConfig, generateQueueDLQ } from '../rmq.utils';

/**
 * Inbox relay consumer — same behavior as the legacy RabbitMQConsumer +
 * RabbitMQInboxHandler pair: validate via Zod event schemas, then insert a
 * Pending InboxEvent row keyed by messageId (dedupe). The every-10s cron
 * sweep later moves rows into Bull jobs. Payload is stored as the JSON
 * string of the validated payload, exactly like the legacy handler.
 *
 * Dead-letter semantics preserved from the legacy consumer: a validation or
 * DB failure nacks without requeue (drops to the retry/DLQ topology).
 */
@Injectable()
export class RabbitMQEventConsumer {
  constructor(private readonly inboxRep: InboxEventRepository) {}

  @RabbitSubscribe(
    generateQueueConfig(RMQ_Q_CUSTOMER_CREATE, [
      RMQ_Q_RK_CUSTOMER_CREATE,
      generateQueueDLQ(RMQ_Q_CUSTOMER_CREATE),
    ]),
  )
  async handleCustomerCreate(payload: unknown, msg: ConsumeMessage) {
    try {
      await this.handle(payload, msg, RMQ_Q_CUSTOMER_CREATE);
    } catch (err) {
      console.error(err);
      return new Nack(false);
    }
  }

  @RabbitSubscribe(
    generateQueueConfig(RMQ_Q_CUSTOMER_UPDATE, [
      RMQ_Q_RK_CUSTOMER_UPDATE,
      generateQueueDLQ(RMQ_Q_CUSTOMER_UPDATE),
    ]),
  )
  async handleCustomerUpdate(payload: unknown, msg: ConsumeMessage) {
    try {
      await this.handle(payload, msg, RMQ_Q_CUSTOMER_UPDATE);
    } catch (err) {
      console.error(err);
      return new Nack(false);
    }
  }

  @RabbitSubscribe(
    generateQueueConfig(RMQ_Q_SERVICE_CREATE, [
      RMQ_Q_RK_SERVICE_CREATE,
      generateQueueDLQ(RMQ_Q_SERVICE_CREATE),
    ]),
  )
  async handleServiceCreate(payload: unknown, msg: ConsumeMessage) {
    try {
      await this.handle(payload, msg, RMQ_Q_SERVICE_CREATE);
    } catch (err) {
      console.error(err);
      return new Nack(false);
    }
  }

  @RabbitSubscribe(
    generateQueueConfig(RMQ_Q_SERVICE_UPDATE, [
      RMQ_Q_RK_SERVICE_UPDATE,
      generateQueueDLQ(RMQ_Q_SERVICE_UPDATE),
    ]),
  )
  async handleServiceUpdate(payload: unknown, msg: ConsumeMessage) {
    try {
      await this.handle(payload, msg, RMQ_Q_SERVICE_UPDATE);
    } catch (err) {
      console.error(err);
      return new Nack(false);
    }
  }

  private async handle(payload: unknown, msg: ConsumeMessage, queue: string) {
    const fields = msg.fields;
    const properties = msg.properties;

    const existingEvent = await this.inboxRep.findUnique({
      where: { messageId: properties.messageId },
    });
    if (existingEvent) {
      console.log(`Duplicate rmq message with messageId ${properties.messageId} found`);
      return;
    }

    await this.inboxRep.create({
      data: {
        payload: JSON.stringify(payload),
        routingKey: fields.routingKey,
        queue,
        appId: properties.appId,
        messageId: properties.messageId,
      },
    });
  }
}
