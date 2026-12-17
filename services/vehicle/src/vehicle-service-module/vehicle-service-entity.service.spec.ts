import { VehicleServiceEntityService } from './vehicle-service-entity.service';
import { FactorRpcClient } from '../infrastructure-modules/rmq-module/factor-rpc.client';

// Repository subclasses carry @Injectable, so their constructor-param types
// (PrismaProvider) are referenced at runtime via decorator metadata — mock
// the module to keep the generated Prisma client out of the jest CJS run.
jest.mock('../infrastructure-modules/prisma-module/prisma.provider', () => ({
  PrismaProvider: class PrismaProvider {},
}));

describe('VehicleServiceEntityService.create (factor RPC)', () => {
  const makeService = (opts: {
    vehicleRep?: any;
    rpcResult?: { success: boolean; result?: any; error?: string };
  }) => {
    const vehicleRep =
      opts.vehicleRep ??
      ({
        findAndCheckExistsBy: jest.fn().mockResolvedValue({ id: 1, customerId: 42 }),
      } as any);
    const vehicleServiceRep = {
      create: jest.fn().mockImplementation(({ data }) => ({ id: 77, ...data })),
    } as any;
    const rpc = {
      requestFactorCreate: jest.fn().mockResolvedValue(
        opts.rpcResult ?? { success: true, result: { id: 99 } },
      ),
    } as unknown as FactorRpcClient;
    return {
      vehicleServiceRep,
      rpc,
      service: new VehicleServiceEntityService(vehicleServiceRep, vehicleRep, rpc),
    };
  };

  const payload = {
    serviceDate: '2026-01-01T10:00:00.000Z',
    mileageAtService: 50000,
    vehicleId: 1,
    serviceId: 10,
    technicianId: 3,
  };

  it('creates the factor via RPC and stores the returned factorId', async () => {
    const { service, rpc } = makeService({});

    const result = await service.create(payload);

    // Legacy RPC payload shape: { customerId, items: [{ quantity: 1, serviceId }] }
    expect(rpc.requestFactorCreate).toHaveBeenCalledWith({
      customerId: 42,
      items: [{ quantity: 1, serviceId: 10 }],
    });
    expect(result).toMatchObject({ id: 77, factorId: 99 });
  });

  it('throws when the factor RPC answers success: false', async () => {
    const { service } = makeService({ rpcResult: { success: false, error: 'factor down' } });

    await expect(service.create(payload)).rejects.toThrow('factor down');
  });
});

describe('toDto mapping (getManyByCustomerId shape)', () => {
  it('flattens service/vehicle/technician names like the legacy reply', async () => {
    const rows = [
      {
        id: 1,
        serviceDate: new Date('2026-01-01T10:00:00.000Z'),
        service: { name: 'Oil change' },
        vehicle: { model: 'Pride' },
        technician: { firstName: 'Ali', lastName: 'Karimi', technicianNumber: 'T-01' },
      },
    ];
    const vehicleServiceRep = {
      findManyWithCount: jest.fn().mockResolvedValue({ items: rows, totalCount: 1 }),
    } as any;
    const vehicleRep = { findAndCheckExistsBy: jest.fn() } as any;
    const rpc = {} as FactorRpcClient;
    const service = new VehicleServiceEntityService(vehicleServiceRep, vehicleRep, rpc);

    const data = await service.getManyByCustomerId(42, {});

    expect(data.items[0]).toMatchObject({
      serviceName: 'Oil change',
      vehicleModel: 'Pride',
      serviceDate: '2026-01-01T10:00:00.000Z',
      technicianName: 'Ali Karimi',
      technicianNumber: 'T-01',
    });
    expect(data.totalCount).toBe(1);
  });
});
