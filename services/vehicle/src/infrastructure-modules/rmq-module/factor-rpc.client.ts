import { Injectable } from '@nestjs/common';
import { AmqpConnection } from '@golevelup/nestjs-rabbitmq';
import { RMQ_EXCHANGE, RMQ_RPC_FACTOR_CREATE } from './config/rmq.config';

export type RpcReply<R> = { success: true; result: R } | { success: false; error: string };

/**
 * RPC client to the factor service (legacy RmqRpcClient: correlation-id +
 * exclusive reply queue + 10s timeout). Uses golevelup's amqpConnection.request
 * — same replyTo/correlationId mechanics — publishing to app_exchange with
 * routing key `factor.create`; factor's @RabbitRPC handler answers. Wire
 * format changes on both sides in the same release train (plan §3.6).
 */
@Injectable()
export class FactorRpcClient {
  constructor(private readonly amqpConnection: AmqpConnection) {}

  async requestFactorCreate<T>(payload: T, timeout = 10000): Promise<RpcReply<any>> {
    try {
      const result = await this.amqpConnection.request({
        exchange: RMQ_EXCHANGE,
        routingKey: RMQ_RPC_FACTOR_CREATE.rpcKey,
        payload,
        timeout,
      });
      // golevelup returns the handler's reply object; factor answers
      // { success, result } | { success, error }.
      if (result && typeof result === 'object' && 'success' in (result as any)) {
        return result as RpcReply<any>;
      }
      return { success: true, result };
    } catch (error: any) {
      return { success: false, error: error?.message ?? 'factor RPC failed' };
    }
  }
}
