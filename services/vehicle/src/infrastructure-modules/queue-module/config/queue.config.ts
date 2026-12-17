// Bull queue names — preserved byte-identical from the legacy bee-queue
// queue-config.ts (dotted names, unlike factor's underscored legacy names).
export const QUEUE_EVENT_CUSTOMER_CREATE = 'vehicle.event-customer.create';
export const QUEUE_EVENT_CUSTOMER_UPDATE = 'vehicle.event-customer.update';
export const QUEUE_EVENT_SERVICE_CREATE = 'vehicle.event-service.create';
export const QUEUE_EVENT_SERVICE_UPDATE = 'vehicle.event-service.update';
export const QUEUE_EVENT_TECHNICIAN_CREATE = 'vehicle.event-technician.create';
export const QUEUE_EVENT_TECHNICIAN_UPDATE = 'vehicle.event-technician.update';
export const QUEUE_EVENT_ROLE_PERMISSION_CREATE = 'vehicle.event-role.permission.create';
export const QUEUE_EVENT_ROLE_PERMISSION_DELETE = 'vehicle.event-role.permission.delete';

// Bull job names (per-queue job identifiers, used by @Process decorators).
export const JOB_EVENT_CUSTOMER_CREATE = 'customer_create';
export const JOB_EVENT_CUSTOMER_UPDATE = 'customer_update';
export const JOB_EVENT_SERVICE_CREATE = 'service_create';
export const JOB_EVENT_SERVICE_UPDATE = 'service_update';
export const JOB_EVENT_TECHNICIAN_CREATE = 'technician_create';
export const JOB_EVENT_TECHNICIAN_UPDATE = 'technician_update';
export const JOB_EVENT_ROLE_PERMISSION_CREATE = 'role_permission_create';
export const JOB_EVENT_ROLE_PERMISSION_DELETE = 'role_permission_delete';
