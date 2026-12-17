import { Injectable } from '@nestjs/common';
import { Nack, RabbitSubscribe } from '@golevelup/nestjs-rabbitmq';
import { AuthService } from '../../../auth-module/auth.service';
import {
  RMQ_Q_PERMISSION_SYNC,
  RMQ_Q_RK_PERMISSION_SYNC,
} from '../config/rmq.config';
import { generateQueueConfig, generateQueueDLQ } from '../rmq.utils';

/**
 * Permission catalog consumer — services publish their permission lists to
 * auth.api-permission.sync; auth is the OWNER of the global catalog, so this
 * consumer applies the payload DIRECTLY (no inbox row, no Bull queue, unlike
 * the reference-table events in vehicle/factor). Same dead-letter semantics
 * as the legacy consumer: validation/apply failure nacks without requeue.
 */
@Injectable()
export class PermissionSyncConsumer {
  constructor(private readonly authService: AuthService) {}

  @RabbitSubscribe(
    generateQueueConfig(RMQ_Q_PERMISSION_SYNC, [
      RMQ_Q_RK_PERMISSION_SYNC,
      generateQueueDLQ(RMQ_Q_PERMISSION_SYNC),
    ]),
  )
  async handlePermissionSync(payload: unknown) {
    try {
      // Basic shape check, then the service re-validates per entry
      // (legacy validated via TypeBox; the payload is a list of
      // {name, type} entries owned by auth's own schema).
      if (!Array.isArray(payload)) throw new Error('permission sync payload must be an array');
      await this.authService.syncPermission(
        payload as { name: string; type: 'Service' | 'Controller' | 'Action' }[],
      );
    } catch (err) {
      console.error('[❌] Consumer failed: permission sync', err);
      return new Nack(false);
    }
  }
}
