// prisma/seed.ts (factor service)
//
// Prisma seed for the factor database. Run via `prisma db seed` (declared
// in prisma.config.ts), typically right after `prisma db push` on a fresh
// environment.
//
// By default this seed is a NO-OP beyond a health check, because every
// meaningful table in factor_db is either:
//   - replicated at runtime from its owner service (CustomerReference from
//     customer, ServiceReference from product) — the RMQ consumers apply
//     customer.api-customer.* / product.api-service.* events carrying the
//     SOURCE id. Seeding demo reference rows here with low ids would
//     collide with the first real replicated row (the consumer's duplicate
//     check dead-letters the event), breaking replication for a real
//     customer or service.
//   - user-created operational data (Factor, FactorItem, Payment) whose
//     foreign keys must point at REAL replicated ids.
//   - infrastructure boxes (InboxEvent/OutboxEvent) that must start empty.
//
// For local demos that never talk to a real environment, set
// SEED_DEMO_DATA=1 to insert a self-consistent demo set: one customer,
// two services, one factor with two items and a CASH payment (reference
// ids in the 9_000_000 range to stay clear of real replicated ids).
//
// Idempotency: the demo path keys on fixed factorNumber/VINs and upserts —
// safe to re-run.

import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../src/infrastructure/database/generated/prisma/client';

const url = new URL(process.env.DATABASE_URL ?? 'mysql://app_user:app_password@127.0.0.1:3306/factor_db');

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

// Demo ids in a range no real replicated row will ever take.
const DEMO = {
  customerId: 9_000_001,
  customerMobile: '09033314999',
  service1Id: 9_000_011,
  service2Id: 9_000_012,
  factorNumber: 'DEMO-FACTOR-000001',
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

  const services = [
    { id: DEMO.service1Id, name: 'Demo Oil Change', price: 800_000, discountPercent: 0 },
    { id: DEMO.service2Id, name: 'Demo Brake Pads', price: 1_200_000, discountPercent: 10 },
  ];
  for (const s of services) {
    await prisma.serviceReference.upsert({ where: { id: s.id }, update: {}, create: s });
  }

  // One factor with two items and a payment, keyed on the unique factorNumber.
  const existing = await prisma.factor.findUnique({ where: { factorNumber: DEMO.factorNumber } });
  if (existing) {
    console.log(`[seed] demo factor ${DEMO.factorNumber} already present`);
    return;
  }

  // totals match the items (1x800_000 + 2x1_200_000 with 10% discount)
  const factor = await prisma.factor.create({
    data: {
      factorNumber: DEMO.factorNumber,
      status: 'PAID',
      totalPrice: 2_960_000,
      totalDiscount: 240_000,
      description: 'Demo factor (seeded)',
      customerId: DEMO.customerId,
      items: {
        create: [
          {
            description: 'Demo oil change (seeded)',
            quantity: 1,
            unitPrice: 800_000,
            totalPrice: 800_000,
            serviceId: DEMO.service1Id,
          },
          {
            description: 'Demo brake pads x2 (seeded)',
            quantity: 2,
            unitPrice: 1_200_000,
            totalPrice: 2_160_000,
            serviceId: DEMO.service2Id,
          },
        ],
      },
    },
  });

  await prisma.payment.create({
    data: {
      amount: 2_960_000,
      method: 'CASH',
      status: 'COMPLETED',
      transactionId: 'DEMO-TX-000001',
      paidAt: new Date('2026-06-01T10:00:00Z'),
      description: 'Demo payment (seeded)',
      factorId: factor.id,
    },
  });

  console.log(`[seed] demo data: customer ${DEMO.customerId}, factor ${DEMO.factorNumber}`);
}

async function main(): Promise<void> {
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
  console.log('[seed] factor database reachable');

  if (process.env.SEED_DEMO_DATA === '1') {
    await seedDemo();
  } else {
    console.log('[seed] skipping demo data (reference tables are runtime-replicated');
    console.log('[seed] from customer/product; demo rows would collide with real');
    console.log('[seed] replication ids). Set SEED_DEMO_DATA=1 for a local demo set.');
  }
  console.log('[seed] factor database seeded');
}

main()
  .catch((e) => {
    console.error('[seed] failed:', e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
