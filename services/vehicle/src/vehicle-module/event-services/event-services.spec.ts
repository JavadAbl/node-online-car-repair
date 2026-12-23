import { CustomerEventService, CreateCustomerEvent } from './customer-event.service';
import { ServiceEventService, CreateServiceEvent } from './service-event.service';
import { TechnicianEventService, CreateTechnicianEvent } from './technician-event.service';

/**
 * Regression spec for the 2026-12-18 crash:
 *   PrismaClientValidationError: Invalid `create()` invocation
 *   Unknown argument `createdAt` (customer-event.service.ts:55)
 *
 * The publishers (customer/product services) send their FULL Prisma row —
 * createdAt, updatedAt, nationalCode, workShift, rating, ... — but the local
 * CustomerReference/ServiceReference/TechnicianReference mirrors keep only a
 * subset of the columns. The event services destructure exactly the local
 * columns, so foreign ones never reach Prisma.
 */

// A full Customers row as the customer service publishes it (schema has
// createdAt/updatedAt; nationalCode arrives from older payloads too).
const fullCustomerRow: CreateCustomerEvent & Record<string, unknown> = {
  id: 1,
  firstName: null,
  lastName: null,
  email: null,
  mobile: '09121234567',
  city: null,
  address: null,
  nationalCode: '0012345678',
  createdAt: '2026-12-18T18:58:27.398Z',
  updatedAt: '2026-12-18T18:58:27.398Z',
};

// A full Service row as the product service publishes it.
const fullServiceRow: CreateServiceEvent & Record<string, unknown> = {
  id: 3,
  name: 'Oil change',
  price: 49.9,
  discountPercent: 10,
  description: 'Engine oil replacement',
  createdAt: '2026-12-18T18:58:27.398Z',
  updatedAt: '2026-12-18T18:58:27.398Z',
};

// A full Technician row as the product service publishes it.
const fullTechnicianRow: CreateTechnicianEvent & Record<string, unknown> = {
  id: 5,
  firstName: 'Javad',
  lastName: 'Akbari',
  technicianNumber: 'T-001',
  mobile: '09121234567',
  workShift: 'MORNING',
  image: null,
  rating: 4.5,
  profession: 'Mechanic',
  createdAt: '2026-12-18T18:58:27.398Z',
  updatedAt: '2026-12-18T18:58:27.398Z',
};

// The exact column sets the local mirrors own (their Prisma schemas).
const CUSTOMER_COLUMNS = ['id', 'firstName', 'lastName', 'email', 'mobile', 'city', 'address'];
const SERVICE_COLUMNS = ['id', 'name', 'price', 'discountPercent'];
const TECHNICIAN_COLUMNS = ['id', 'firstName', 'lastName', 'technicianNumber', 'mobile'];

function mockRepo() {
  return {
    create: jest.fn().mockResolvedValue({ id: 1 }),
    upsert: jest.fn().mockResolvedValue({ id: 1 }),
    update: jest.fn().mockResolvedValue({ id: 1 }),
    checkDuplicateBy: jest.fn().mockResolvedValue(undefined),
    findAndCheckExistsBy: jest.fn().mockResolvedValue({ id: 1 }),
  };
}

// The contract: only local columns are present, every foreign key is absent.
// (Keys explicitly destructured to undefined are fine — Prisma ignores them.)
function expectOnlyLocalColumns(data: Record<string, unknown>, localColumns: string[]) {
  const keys = Object.keys(data);
  for (const key of keys) {
    expect(localColumns).toContain(key);
  }
  for (const foreign of ['createdAt', 'updatedAt', 'nationalCode', 'description', 'workShift', 'image', 'rating', 'profession']) {
    expect(keys).not.toContain(foreign);
  }
}

describe('mirror event services pick only local columns (regression: PrismaClientValidationError)', () => {
  describe('CustomerEventService', () => {
    it('createCustomer forwards ONLY the CustomerReference columns even for a full-row payload', async () => {
      const rep = mockRepo();
      const svc = new CustomerEventService(rep as any);

      await svc.createCustomer(fullCustomerRow as CreateCustomerEvent);

      const { data } = rep.create.mock.calls[0][0];
      expectOnlyLocalColumns(data, CUSTOMER_COLUMNS);
      expect(data.mobile).toBe('09121234567');
    });

    it('updateCustomer forwards ONLY the CustomerReference columns', async () => {
      const rep = mockRepo();
      const svc = new CustomerEventService(rep as any);

      await svc.updateCustomer({ ...fullCustomerRow, city: 'Tehran' } as any);

      const { data } = rep.update.mock.calls[0][0];
      expectOnlyLocalColumns(data, CUSTOMER_COLUMNS.filter((c) => c !== 'id'));
      expect(data.city).toBe('Tehran');
    });
  });

  describe('ServiceEventService', () => {
    it('createService forwards ONLY the ServiceReference columns', async () => {
      const rep = mockRepo();
      const svc = new ServiceEventService(rep as any);

      await svc.createService(fullServiceRow as CreateServiceEvent);

      const { data } = rep.create.mock.calls[0][0];
      expectOnlyLocalColumns(data, SERVICE_COLUMNS);
      expect(data.name).toBe('Oil change');
    });

    it('updateService forwards ONLY the ServiceReference columns', async () => {
      const rep = mockRepo();
      const svc = new ServiceEventService(rep as any);

      await svc.updateService({ ...fullServiceRow, price: 59.9 } as any);

      const { data } = rep.update.mock.calls[0][0];
      expectOnlyLocalColumns(data, SERVICE_COLUMNS.filter((c) => c !== 'id'));
      expect(data.price).toBe(59.9);
    });
  });

  describe('TechnicianEventService', () => {
    it('createTechnician upserts ONLY the TechnicianReference columns', async () => {
      const rep = mockRepo();
      const svc = new TechnicianEventService(rep as any);

      await svc.createTechnician(fullTechnicianRow as CreateTechnicianEvent);

      const { create: data } = rep.upsert.mock.calls[0][0];
      expectOnlyLocalColumns(data, TECHNICIAN_COLUMNS);
      expect(data.technicianNumber).toBe('T-001');
    });

    it('updateTechnician forwards ONLY the TechnicianReference columns', async () => {
      const rep = mockRepo();
      const svc = new TechnicianEventService(rep as any);

      await svc.updateTechnician({ ...fullTechnicianRow, lastName: 'Moradi' } as any);

      const { data } = rep.update.mock.calls[0][0];
      expectOnlyLocalColumns(data, TECHNICIAN_COLUMNS.filter((c) => c !== 'id'));
      expect(data.lastName).toBe('Moradi');
    });
  });
});
