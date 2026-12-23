// prisma/seed.ts (vehicle service)
//
// Prisma seed for the vehicle database. Run via `prisma db seed` (declared
// in prisma.config.ts), typically right after `prisma db push` on a fresh
// environment.
//
// By default this seed is a NO-OP beyond a health check, because every
// meaningful table in vehicle_db is either:
//   - replicated at runtime from its owner service (CustomerReference from
//     customer, ServiceReference from product, TechnicianReference from
//     product) — the RMQ consumers apply auth.api-user.create /
//     customer.api-customer.* / product.api-service.* events carrying the
//     SOURCE id. Seeding demo reference rows here with low ids would
//     collide with the first real replicated row (checkDuplicateBy dead-
//     letters the event), breaking replication for a real customer.
//   - user-created operational data (Vehicle, VehicleService) whose
//     foreign keys must point at REAL replicated customer/service ids —
//     demo vehicles would reference rows that don't exist yet.
//   - infrastructure boxes (InboxEvent/OutboxEvent) that must start empty.
//
// For local demos that never talk to a real environment, set
// SEED_DEMO_DATA=1 to insert a self-consistent demo set: one customer,
// one service, one technician, two vehicles and one service record (ids
// in the 9_000_000 range to stay clear of real replicated ids).
//
// Idempotency: the demo path uses fixed ids and upserts — safe to re-run.

import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../src/infrastructure/database/generated/prisma/client';

const url = new URL(process.env.DATABASE_URL ?? 'mysql://app_user:app_password@127.0.0.1:3306/vehicle_db');

const prisma = new PrismaClient({
  adapter: new PrismaMariaDb({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ''),
    ssl: false,
    allowPublicKeyRetrieval: true,
  }),
});

// Demo ids in a range no real replicated row will ever take (auto-increment
// ids start at 1; the source services would need 9M+ customers to collide).
const DEMO = {
  customerId: 9_000_001,
  customerMobile: '09033314999',
  serviceId: 9_000_002,
  technicianId: 9_000_003,
  vehicle1Vin: 'DEMO-VEHICLE-0000001',
  vehicle2Vin: 'DEMO-VEHICLE-0000002',
} as const;

async function seedDemo(): Promise<void> {
  // Reference rows (mirrors of customer/product rows; demo-only).
  await prisma.customerReference.upsert({
    where: { id: DEMO.customerId },
    update: {
      firstName: 'Demo',
      lastName: 'Customer',
      email: 'demo.customer@example.com',
      mobile: DEMO.customerMobile,
      city: 'Tehran',
      address: 'Demo Street 1',
    },
    create: {
      id: DEMO.customerId,
      firstName: 'Demo',
      lastName: 'Customer',
      email: 'demo.customer@example.com',
      mobile: DEMO.customerMobile,
      city: 'Tehran',
      address: 'Demo Street 1',
    },
  });

  await prisma.serviceReference.upsert({
    where: { id: DEMO.serviceId },
    update: {},
    create: {
      id: DEMO.serviceId,
      name: 'Demo Oil Change',
      price: 1_500_000,
      discountPercent: 0,
    },
  });

  await prisma.technicianReference.upsert({
    where: { id: DEMO.technicianId },
    update: {},
    create: {
      id: DEMO.technicianId,
      firstName: 'Demo',
      lastName: 'Technician',
      technicianNumber: 'TECH-DEMO-001',
    },
  });

  // Vehicles owned by the demo customer.
  const vehicleData = [
    {
      vin: DEMO.vehicle1Vin,
      make: 'Toyota',
      model: 'Corolla',
      year: 2021,
      trim: 'SE',
      fuelType: 'Gasoline' as const,
      transmission: 'Automatic' as const,
      engine: '1.8L I4',
      color: 'White',
      mileage: 45_000,
      licensePlate: '12-A-345',
      state: 'Tehran',
      description: 'Demo vehicle 1 (seeded)',
    },
    {
      vin: DEMO.vehicle2Vin,
      make: 'Kia',
      model: 'Sportage',
      year: 2023,
      trim: 'LX',
      fuelType: 'Hybrid' as const,
      transmission: 'DualClutch' as const,
      engine: '1.6L I4 Turbo',
      color: 'Gray',
      mileage: 12_500,
      licensePlate: '22-B-678',
      state: 'Tehran',
      description: 'Demo vehicle 2 (seeded)',
    },
  ];

  const vehicles: { id: number }[] = [];
  for (const v of vehicleData) {
    vehicles.push(
      await prisma.vehicle.upsert({
        where: { vin: v.vin },
        update: {},
        create: { ...v, customerId: DEMO.customerId },
      }),
    );
  }

  // One completed service record on the first vehicle.
  const existingService = await prisma.vehicleService.findFirst({
    where: { vehicleId: vehicles[0].id, mileageAtService: 40_000 },
  });
  if (!existingService) {
    await prisma.vehicleService.create({
      data: {
        serviceDate: new Date('2026-06-01T09:00:00Z'),
        mileageAtService: 40_000,
        description: 'Demo 40k service (seeded)',
        status: 'Done',
        factorId: 9_000_001,
        vehicleId: vehicles[0].id,
        serviceId: DEMO.serviceId,
        technicianId: DEMO.technicianId,
      },
    });
  }

  console.log(`[seed] demo data: customer ${DEMO.customerId}, vehicles ${DEMO.vehicle1Vin}/${DEMO.vehicle2Vin}`);
}

async function main(): Promise<void> {
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
  console.log('[seed] vehicle database reachable');

  if (process.env.SEED_DEMO_DATA === '1') {
    await seedDemo();
  } else {
    console.log('[seed] skipping demo data (reference tables are runtime-replicated');
    console.log('[seed] from customer/product; demo rows would collide with real');
    console.log('[seed] replication ids). Set SEED_DEMO_DATA=1 for a local demo set.');
  }
  console.log('[seed] vehicle database seeded');
}

main()
  .catch((e) => {
    console.error('[seed] failed:', e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
