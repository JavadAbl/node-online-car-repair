// RMQ topology for the vehicle service — wire contract, byte-identical to the
// legacy rmq-config.ts. Exchange: app_exchange (direct). Queue names and
// routing keys stay exactly as before; consumers get the retry(60s)/DLQ
// pattern via generateQueueRetryConfig/generateQueueConfig.
export const RMQ_APP_ID = 'vehicle.api';
export const RMQ_EXCHANGE = 'app_exchange';

//Consume queues (inbox relay)
export const RMQ_Q_CUSTOMER_CREATE = 'vehicle.api-customer.create';
export const RMQ_Q_RK_CUSTOMER_CREATE = 'customer.api-customer.create';

export const RMQ_Q_CUSTOMER_UPDATE = 'vehicle.api-customer.update';
export const RMQ_Q_RK_CUSTOMER_UPDATE = 'customer.api-customer.update';

export const RMQ_Q_SERVICE_CREATE = 'vehicle.api-service.create';
export const RMQ_Q_RK_SERVICE_CREATE = 'service.api-service.create';

export const RMQ_Q_SERVICE_UPDATE = 'vehicle.api-service.update';
export const RMQ_Q_RK_SERVICE_UPDATE = 'service.api-service.update';

export const RMQ_Q_TECHNICIAN_CREATE = 'vehicle.api-technician.create';
export const RMQ_Q_RK_TECHNICIAN_CREATE = 'service.api-technician.create';

export const RMQ_Q_TECHNICIAN_UPDATE = 'vehicle.api-technician.update';
export const RMQ_Q_RK_TECHNICIAN_UPDATE = 'service.api-technician.update';

export const RMQ_Q_AUTH_ROLE_PERMISSION_CREATE = 'vehicle.api-role.permission.create';
export const RMQ_Q_RK_AUTH_ROLE_PERMISSION_CREATE = 'auth.api-role.permission.create';

export const RMQ_Q_AUTH_ROLE_PERMISSION_DELETE = 'vehicle.api-role.permission.delete';
export const RMQ_Q_RK_AUTH_ROLE_PERMISSION_DELETE = 'auth.api-role.permission.delete';

//Publish routing keys
export const RMQ_P_RK_PERMISSIONS = 'auth.api-permission.sync';

//RPC call to factor (legacy: queue factor.api-rpc + x-rpc-key factor.create).
//The Nest client publishes to the app_exchange with routing key factor.create
// (factor's @RabbitRPC consumes it); both sides migrate in the same train.
export const RMQ_RPC_FACTOR_CREATE = { queue: 'factor.api-rpc', rpcKey: 'factor.create' };
