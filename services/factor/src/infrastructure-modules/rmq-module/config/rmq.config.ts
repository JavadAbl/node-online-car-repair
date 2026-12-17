// RMQ topology for the factor service — wire contract, byte-identical to the
// legacy rmq-config.ts. Exchange: app_exchange (direct). Queue names and
// routing keys stay exactly as before; consumers additionally get the
// retry(60s TTL)/DLQ pattern via generateQueueRetryConfig/generateQueueConfig.
export const RMQ_APP_ID = 'factor.api';
export const RMQ_EXCHANGE = 'app_exchange';

//Consume queues (inbox relay)
export const RMQ_Q_CUSTOMER_CREATE = 'factor.api-customer.create';
export const RMQ_Q_RK_CUSTOMER_CREATE = 'customer.api-customer.create';

export const RMQ_Q_CUSTOMER_UPDATE = 'factor.api-customer.update';
export const RMQ_Q_RK_CUSTOMER_UPDATE = 'customer.api-customer.update';

export const RMQ_Q_SERVICE_CREATE = 'factor.api-service.create';
export const RMQ_Q_RK_SERVICE_CREATE = 'service.api-service.create';

export const RMQ_Q_SERVICE_UPDATE = 'factor.api-service.update';
export const RMQ_Q_RK_SERVICE_UPDATE = 'service.api-service.update';

//RPC server queue (vehicle -> factor.create)
export const RMQ_Q_RPC = 'factor.api-rpc';
export const RMQ_RPC_KEY_FACTOR_CREATE = 'factor.create';

//Publish routing keys
export const RMQ_P_RK_PERMISSIONS = 'auth.api-permission.sync';
