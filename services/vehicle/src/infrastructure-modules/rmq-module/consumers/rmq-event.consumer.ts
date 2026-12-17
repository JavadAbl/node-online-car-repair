import { Injectable } from '@nestjs/common';
import { Nack, RabbitSubscribe } from '@golevelup/nestjs-rabbitmq';
import { type ConsumeMessage } from 'amqplib';
import { InboxEventRepository } from '../../event-box-module/Repositories/event-box.repositories';
import {
  RMQ_Q_AUTH_ROLE_PERMISSION_CREATE,
  RMQ_Q_AUTH_ROLE_PERMISSION_DELETE,
  RMQ_Q_CUSTOMER_CREATE,
  RMQ_Q_CUSTOMER_UPDATE,
  RMQ_Q_RK_AUTH_ROLE_PERMISSION_CREATE,
  RMQ_Q_RK_AUTH_ROLE_PERMISSION_DELETE,
  RMQ_Q_RK_CUSTOMER_CREATE,
  RMQ_Q_RK_CUSTOMER_UPDATE,
  RMQ_Q_RK_SERVICE_CREATE,
  RMQ_Q_RK_SERVICE_UPDATE,
  RMQ_Q_RK_TECHNICIAN_CREATE,
  RMQ_Q_RK_TECHNICIAN_UPDATE,
  RMQ_Q_SERVICE_CREATE,
  RMQ_Q_SERVICE_UPDATE,
  RMQ_Q_TECHNICIAN_CREATE,
  RMQ_Q_TECHNICIAN_UPDATE,
} from '../config/rmq.config';
import { generateQueueConfig, generateQueueDLQ } from '../rmq.utils';

/**
 * Inbox relay consumer — same behavior as the legacy RabbitMQConsumer +
 * RabbitMQInboxHandler pair: insert a Pending InboxEvent row keyed by
 * messageId (dedupe). The every-10s cron sweep later moves rows into Bull
 * jobs. Validation happens in the Bull worker (legacy validated in the
 * consumer and dropped invalid messages into the retry/DLQ topology; the
 * new consumer keeps dead-letter semantics by nacking without requeue on
 * any failure).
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

  @RabbitSubscribe(
    generateQueueConfig(RMQ_Q_TECHNICIAN_CREATE, [
      RMQ_Q_RK_TECHNICIAN_CREATE,
      generateQueueDLQ(RMQ_Q_TECHNICIAN_CREATE),
    ]),
  )
  async handleTechnicianCreate(payload: unknown, msg: ConsumeMessage) {
    try {
      await this.handle(payload, msg, RMQ_Q_TECHNICIAN_CREATE);
    } catch (err) {
      console.error(err);
      return new Nack(false);
    }
  }

  @RabbitSubscribe(
    generateQueueConfig(RMQ_Q_TECHNICIAN_UPDATE, [
      RMQ_Q_RK_TECHNICIAN_UPDATE,
      generateQueueDLQ(RMQ_Q_TECHNICIAN_UPDATE),
    ]),
  )
  async handleTechnicianUpdate(payload: unknown, msg: ConsumeMessage) {
    try {
      await this.handle(payload, msg, RMQ_Q_TECHNICIAN_UPDATE);
    } catch (err) {
      console.error(err);
      return new Nack(false);
    }
  }

  @RabbitSubscribe(
    generateQueueConfig(RMQ_Q_AUTH_ROLE_PERMISSION_CREATE, [
      RMQ_Q_RK_AUTH_ROLE_PERMISSION_CREATE,
      generateQueueDLQ(RMQ_Q_AUTH_ROLE_PERMISSION_CREATE),
    ]),
  )
  async handleRolePermissionCreate(payload: unknown, msg: ConsumeMessage) {
    try {
      await this.handle(payload, msg, RMQ_Q_AUTH_ROLE_PERMISSION_CREATE);
    } catch (err) {
      console.error(err);
      return new Nack(false);
    }
  }

  @RabbitSubscribe(
    generateQueueConfig(RMQ_Q_AUTH_ROLE_PERMISSION_DELETE, [
      RMQ_Q_RK_AUTH_ROLE_PERMISSION_DELETE,
      generateQueueDLQ(RMQ_Q_AUTH_ROLE_PERMISSION_DELETE),
    ]),
  )
  async handleRolePermissionDelete(payload: unknown, msg: ConsumeMessage) {
    try {
      await this.handle(payload, msg, RMQ_Q_AUTH_ROLE_PERMISSION_DELETE);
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
