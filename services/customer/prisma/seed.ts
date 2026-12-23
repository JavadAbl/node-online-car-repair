// Prisma seed for the customer database. The demo row uses the same fixed
// source id as auth and the CustomerReference rows in downstream services.

import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../src/generated/prisma/client';

const url = new URL(process.env.DATABASE_URL ?? 'mysql://app_user:app_password@127.0.0.1:3306/customer_db');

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

const DEMO_CUSTOMER = {
  id: 9_000_001,
  firstName: 'Demo',
  lastName: 'Customer',
  email: 'demo.customer@example.com',
  mobile: '09033314999',
  city: 'Tehran',
  address: 'Demo Street 1',
} as const;

async function main(): Promise<void> {
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
  console.log('[seed] customer database reachable');

  if (process.env.SEED_DEMO_DATA === '1') {
    await prisma.customers.upsert({
      where: { id: DEMO_CUSTOMER.id },
      update: {
        firstName: DEMO_CUSTOMER.firstName,
        lastName: DEMO_CUSTOMER.lastName,
        email: DEMO_CUSTOMER.email,
        mobile: DEMO_CUSTOMER.mobile,
        city: DEMO_CUSTOMER.city,
        address: DEMO_CUSTOMER.address,
      },
      create: DEMO_CUSTOMER,
    });
    console.log(`[seed] demo customer ${DEMO_CUSTOMER.id} (${DEMO_CUSTOMER.mobile})`);
  } else {
    console.log('[seed] skipping demo data; set SEED_DEMO_DATA=1 for a local demo customer');
  }

  console.log('[seed] customer database seeded');
}

main()
  .catch((e) => {
    console.error('[seed] failed:', e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
