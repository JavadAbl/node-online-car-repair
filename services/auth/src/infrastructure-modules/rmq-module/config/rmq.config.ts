// RMQ topology for the auth service — wire contract preserved from the
// legacy rmq-config.ts. NOTE: RMQ_APP_ID was "vehicle.api" in the legacy
// file (copy-paste origin); kept byte-identical — it is only an audit
// label on published messages (plan §8).
export const RMQ_APP_ID = 'vehicle.api';
export const RMQ_EXCHANGE = 'app_exchange';

//Consume queue (permission catalog sync — every service publishes here)
export const RMQ_Q_PERMISSION_SYNC = 'auth.api-permission.sync';
export const RMQ_Q_RK_PERMISSION_SYNC = 'auth.api-permission.sync';

//Publish routing keys
export const RMQ_P_RK_PERMISSIONS = 'auth.api-permission.sync';
export const RMQ_P_RK_USER_CREATE = 'auth.api-user.create';
export const RMQ_P_RK_USER_UPDATE = 'auth.api-user.update';
export const RMQ_Q_TECHNICIAN_USER_CREATE = 'auth.api-technician.user.create';
export const RMQ_Q_RK_TECHNICIAN_USER_CREATE = 'auth.api-technician.user.create';
export const RMQ_P_RK_ROLE_PERMISSION_CREATE = 'auth.api-role.permission.create';
export const RMQ_P_RK_ROLE_PERMISSION_DELETE = 'auth.api-role.permission.delete';
