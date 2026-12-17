import { RMQ_EXCHANGE } from './config/rmq.config';

// Same retry/DLQ topology the legacy RabbitMQSetup asserted by hand:
//   <queue>-retry  (TTL 60s, DLX -> <queue>-dlq)
//   <queue>        (DLX -> <queue>-retry-rk, bound to exchange + routing key + dlq)
//   <queue>-dlq    (bound to the exchange)
export const generateQueueRetry = (queue: string) => `${queue}-retry`;
export const generateQueueRetryRK = (queue: string) => `${queue}-retry-rk`;
export const generateQueueDLQ = (queue: string) => `${queue}-dlq`;

export const generateQueueRetryConfig = (queueRetry: string) => ({
  exchange: RMQ_EXCHANGE,
  name: generateQueueRetry(queueRetry),
  routingKey: [generateQueueRetryRK(queueRetry)],
  options: {
    deadLetterExchange: RMQ_EXCHANGE,
    deadLetterRoutingKey: generateQueueDLQ(queueRetry),
    messageTtl: 60000,
  },
});

export const generateQueueConfig = (queueName: string, routingKeys: string[]) => ({
  exchange: RMQ_EXCHANGE,
  queue: queueName,
  routingKey: routingKeys,
  queueOptions: {
    channel: queueName,
    deadLetterExchange: RMQ_EXCHANGE,
    deadLetterRoutingKey: generateQueueRetryRK(queueName),
  },
});
