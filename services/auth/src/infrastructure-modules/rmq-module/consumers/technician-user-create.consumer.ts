import { Injectable } from '@nestjs/common';
import { Nack, RabbitSubscribe } from '@golevelup/nestjs-rabbitmq';
import { UserService } from '../../../user-module/user.service';
import {
  RMQ_Q_RK_TECHNICIAN_USER_CREATE,
  RMQ_Q_TECHNICIAN_USER_CREATE,
} from '../config/rmq.config';
import { generateQueueConfig, generateQueueDLQ } from '../rmq.utils';

@Injectable()
export class TechnicianUserCreateConsumer {
  constructor(private readonly userService: UserService) {}

  @RabbitSubscribe(
    generateQueueConfig(RMQ_Q_TECHNICIAN_USER_CREATE, [
      RMQ_Q_RK_TECHNICIAN_USER_CREATE,
      generateQueueDLQ(RMQ_Q_TECHNICIAN_USER_CREATE),
    ]),
  )
  async handle(payload: unknown) {
    try {
      if (
        !payload ||
        typeof payload !== 'object' ||
        !('mobile' in payload) ||
        typeof payload.mobile !== 'string' ||
        !payload.mobile.trim()
      ) {
        throw new Error('technician user payload must include a mobile number');
      }
      await this.userService.provisionTechnicianUser(payload.mobile.trim());
    } catch (err) {
      console.error('[❌] Consumer failed: technician user create', err);
      return new Nack(false);
    }
  }
}
