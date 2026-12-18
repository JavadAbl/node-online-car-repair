import { AuthService } from './auth.service';
import { RabbitMQPublisher } from '../rmq-module/rmq-publisher.service';

/**
 * Regression spec: factor's APP_PERMISSIONS must seed its Service entry.
 * Auth's syncPermission rejects payloads without one ("Permission sync
 * payload is missing its Service entry"), which crashed the permission
 * catalog sync at boot on 2026-12-18.
 */
describe('factor AuthService permission seeding', () => {
  it('setupPermissions publishes a list whose FIRST entry is the factor Service permission', async () => {
    const publisher = { publishNoLog: jest.fn(), publish: jest.fn() } as unknown as jest.Mocked<RabbitMQPublisher>;
    const service = new AuthService(publisher);

    class FactorController {
      createFactor() {}
    }
    service.addControllerPermissions(FactorController);
    await service.setupPermissions();

    const payload = publisher.publishNoLog.mock.calls[0][1] as { name: string; type: string }[];
    const serviceEntries = payload.filter((p) => p.type === 'Service');
    expect(serviceEntries).toHaveLength(1);
    expect(serviceEntries[0].name).toBe('factor');
    // Controller/Action entries follow the Service seed
    expect(payload[0].type).toBe('Service');
    expect(payload.some((p) => p.type === 'Controller' && p.name === 'factor.FactorController')).toBe(true);
    expect(payload.some((p) => p.type === 'Action')).toBe(true);
  });
});
