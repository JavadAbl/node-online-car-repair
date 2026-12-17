import { FactorService } from './factor.service';

describe('FactorService (create math + missing-service error)', () => {
  const makeService = (serviceRepFindMany: jest.Mock) => {
    const factorRep = { create: jest.fn(), findUnique: jest.fn(), findManyWithCount: jest.fn() };
    const customerRep = { findAndCheckExistsBy: jest.fn().mockResolvedValue({ id: 1 }) };
    const prismaProvider = { $transaction: jest.fn() } as any;
    return {
      factorRep,
      service: new FactorService(factorRep as any, customerRep as any, { findMany: serviceRepFindMany } as any, prismaProvider),
    };
  };

  it('computes per-item prices and totals from the service reference (legacy math)', async () => {
    const findMany = jest.fn().mockResolvedValue([
      { id: 10, name: 'Oil change', price: 100, discountPercent: 10 },
    ]);
    const { factorRep, service } = makeService(findMany);
    factorRep.create.mockImplementation(({ data }) => ({ id: 99, ...data }));

    const result = await service.create({
      customerId: 1,
      description: null,
      items: [{ serviceId: 10, quantity: 2, description: null }],
    });

    // 100 * 2 = 200 total price; discount = 10% of 100 * 2 = 20
    expect(factorRep.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          totalPrice: 200,
          totalDiscount: 20,
          items: { createMany: { data: [expect.objectContaining({ unitPrice: 100, totalPrice: 200 })] } },
        }),
      }),
    );
    expect(result.id).toBe(99);
    expect(result.factorNumber).toMatch(/^FACTOR-\d+-\d+$/);
  });

  it('defaults item quantity to 1 when omitted (legacy Zod default)', async () => {
    const findMany = jest.fn().mockResolvedValue([{ id: 10, name: 'Wash', price: 50, discountPercent: 0 }]);
    const { factorRep, service } = makeService(findMany);
    factorRep.create.mockImplementation(({ data }) => ({ id: 1, ...data }));

    await service.create({
      customerId: 1,
      description: null,
      items: [{ serviceId: 10, description: null }],
    });

    expect(factorRep.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ totalPrice: 50, totalDiscount: 0 }),
      }),
    );
  });

  it('throws when a referenced service does not exist', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const { service } = makeService(findMany);

    await expect(
      service.create({
        customerId: 1,
        description: null,
        items: [{ serviceId: 10, quantity: 1, description: null }],
      }),
    ).rejects.toThrow(/Services with IDs 10 not found/);
  });
});
