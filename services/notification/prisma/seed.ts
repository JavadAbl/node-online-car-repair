// prisma/seed.ts (notification service)
//
// Prisma seed for the notification database. Run via `prisma db seed`
// (declared in prisma.config.ts), typically right after `prisma db push`
// on a fresh environment.
//
// This seed is a deliberate NO-OP beyond a health check: notification_db
// has only two tables and both are runtime-owned:
//   - InboxEvent: rows are inserted by the RMQ inbox pattern as events are
//     consumed — a seeded row would look like a stuck pending event to the
//     inbox sweeper.
//   - EmailLog: an append-only audit trail of emails actually sent (the
//     legacy code wrote logs for every SMTP attempt) — fake entries would
//     mislead any delivery-statistics tooling.
//
// There is no permission catalog here either (notification has no guarded
// HTTP surface; the health route is @Public and the service publishes no
// permissions to auth.api-permission.sync). Nothing legitimate to seed.

import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../src/infrastructure/database/generated/prisma/client';

const url = new URL(process.env.DATABASE_URL ?? 'mysql://app_user:app_password@127.0.0.1:3306/notification_db');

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

async function main(): Promise<void> {
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
  console.log('[seed] notification database reachable');
  console.log('[seed] nothing to seed: InboxEvent and EmailLog are runtime-owned');
  console.log('[seed] (inbox processing state + append-only delivery audit log)');
  console.log('[seed] notification database seeded');
}

main()
  .catch((e) => {
    console.error('[seed] failed:', e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
