// Bull queue names — preserved byte-identical from the legacy bee-queue
// queue-config.ts. NOTE: these carry a legacy `vehicle.` prefix even though
// they are factor-local queues (copy-paste origin, plan §8 item 14). They do
// not collide with vehicle's own queues (`vehicle.event_customer_create` vs
// vehicle's `vehicle.event-customer.create`), so the names stay unchanged.
export const QUEUE_EVENT_CUSTOMER_CREATE = 'vehicle.event_customer_create';
export const QUEUE_EVENT_CUSTOMER_UPDATE = 'vehicle.event_customer_update';
export const QUEUE_EVENT_SERVICE_CREATE = 'vehicle.event_service_create';
export const QUEUE_EVENT_SERVICE_UPDATE = 'vehicle.event_service_update';

// Bull job names (per-queue job identifiers, used by @Process decorators).
export const JOB_EVENT_CUSTOMER_CREATE = 'customer_create';
export const JOB_EVENT_CUSTOMER_UPDATE = 'customer_update';
export const JOB_EVENT_SERVICE_CREATE = 'service_create';
export const JOB_EVENT_SERVICE_UPDATE = 'service_update';
