// services.ts — the proxy map, preserved from the legacy services.ts.
// Key = the URL prefix the client calls (/<name>/...); value = the upstream
// base URL. The product service is registered twice on purpose: it also
// hosts the Service + Technician domain, which the client addresses under
// its own prefix (Service-Api/...); the wildcard strips the prefix before
// forwarding.
import { AppConfig } from '../common/config/config.type';

export const buildServices = (config: AppConfig): Record<string, string> => ({
  'notification-api': config.NOTIFICATION_SERVICE_URL,
  'vehicle-api': config.VEHICLE_SERVICE_URL,
  'auth-api': config.AUTH_SERVICE_URL,
  'product-api': config.PRODUCT_SERVICE_URL,
  // The product service also hosts the car-repair Service + Technician
  // domain (controllers 'Service' and 'Technicians'). The client calls it
  // under its own prefix (Service-Api/Service, Service-Api/Technicians,
  // Service-Api/uploads/*), so it is registered here a second time pointing
  // at the same instance — the gateway wildcard strips the prefix before
  // forwarding.
  'service-api': config.PRODUCT_SERVICE_URL,
  'customer-api': config.CUSTOMER_SERVICE_URL,
  'factor-api': config.FACTOR_SERVICE_URL,
});
