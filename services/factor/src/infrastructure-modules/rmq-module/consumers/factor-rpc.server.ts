import { Injectable } from '@nestjs/common';
import { RabbitRPC } from '@golevelup/nestjs-rabbitmq';
import { FactorService } from 'src/factor-module/factor.service';
import {
  RMQ_EXCHANGE,
  RMQ_Q_RPC,
  RMQ_RPC_KEY_FACTOR_CREATE,
} from '../config/rmq.config';

/**
 * RPC server: vehicle asks factor to create the invoice when a vehicle
 * service is created. Legacy wire format dispatched on the `x-rpc-key`
 * header with a JSON body; the Nest version dispatches on the routing key
 * via golevelup's RabbitRPC (both sides migrate in the same release train,
 * see plan §3.6). Reply shape preserved: { success, result } | { success,
 * error } — golevelup serializes whatever the handler returns.
 */
@Injectable()
export class FactorRpcServer {
  constructor(private readonly factorService: FactorService) {}

  @RabbitRPC({
    exchange: RMQ_EXCHANGE,
    routingKey: RMQ_RPC_KEY_FACTOR_CREATE,
    queue: RMQ_Q_RPC,
    // RabbitMQ 4 rejects non-durable non-exclusive ("transient") queues by
    // default, so the RPC queue must be durable; the 10s TTL is preserved.
    queueOptions: { durable: true, messageTtl: 10000 },
    createQueueIfNotExists: true,
  })
  async factorCreate(payload: any) {
    try {
      const result = await this.factorService.create(payload);
      return { success: true, result };
    } catch (error: any) {
      console.error('[RPC] factor.create failed:', error?.message);
      return { success: false, error: error?.message };
    }
  }
}
