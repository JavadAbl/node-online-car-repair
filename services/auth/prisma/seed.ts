// prisma/seed.ts (auth service)
//
// Prisma seed for the auth database. Run via `prisma db seed` (declared in
// prisma.config.ts) — typically right after `prisma db push` when bringing
// up a fresh environment (compose.local.yaml + mysql-init/init.sql create
// the empty auth_db).
//
// What this seed owns — and what it deliberately does NOT:
//
//   PermissionReference rows (the global permission catalog) are normally
//   populated at RUNTIME by the permission-sync flow: every service
//   publishes its derived permission list to auth.api-permission.sync at
//   boot and PermissionSyncConsumer upserts them. A fresh database
//   therefore self-populates as soon as the services boot. This seed
//   pre-creates the catalog entries for ALL services from the same
//   derivation rules (<service>.<Controller>.<handler> — see
//   services/*/src/.../auth.utils.ts generateActionPermissionName and
//   packages/common/src/permissions.ts) for two reasons:
//     1. RolePermission rows below need a PermissionReference to reference.
//     2. An operator can assign grants BEFORE every service has booted at
//        least once. The boot-time sync is compatible with the seed: it
//        upserts declared names and deletes only undeclared ones, so
//        granted rows always survive.
//
//   RolePermission rows (role -> permission grants) have NO runtime sync
//   path — they are admin-managed data. This seed grants:
//     - Admin:    every service-level root (the guard additionally has a
//                 hard-coded Admin bypass; the rows keep the data model
//                 honest for tools that read grants directly)
//     - Customer: the customer service root plus the read actions used by
//                 the customer panel (own vehicles, service history, and
//                 the services/technicians catalog)
//     - Operator: the factor + vehicle + product roots (back-office staff
//                 manage repairs, factors and stock)
//
//   The bootstrap Admin USER is NOT created here: it is owned by the
//   boot-time SeedService (src/auth-module/seed.service.ts), which is
//   env-driven (SEED_ADMIN_MOBILE) and publishes auth.api-user.create with
//   isCustomer=false (customer-service only creates a Customers row for
//   isCustomer users; the admin gets one after their first OTP login).
//   Keep SEED_ADMIN_MOBILE set in .env (see .env.local.example) and the
//   first boot creates the admin.
//   A local demo Customer USER is seeded only with SEED_DEMO_DATA=1 so its
//   fixed id matches the customer and vehicle demo rows across databases.
//
// Idempotency: catalog entries are upserted, the seeded roles' grants are
// deleted and re-created wholesale — safe to re-run on every reset.

import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../src/infrastructure/database/generated/prisma/client';
import { Role } from '../src/infrastructure/database/generated/prisma/enums';

// The prisma.config.ts datasource URL (DATABASE_URL) is what `prisma db
// seed` connects with — mirror it here instead of the app's ConfigService.
const url = new URL(process.env.DATABASE_URL ?? 'mysql://app_user:app_password@127.0.0.1:3306/auth_db');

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

const DEMO_CUSTOMER = { id: 9_000_001, mobile: '09033314999' } as const;

/**
 * Same derivation as the boot-time collectRoutePermissions + derivePermissionList:
 * one Service entry, one Controller entry per controller, one Action entry
 * per handler. Handler lists below mirror the controller prototypes — keep
 * them in sync when routes change (the runtime sync self-heals drift).
 */
function servicePermissions(
  service: string,
  controllers: Record<string, string[]>,
): { name: string; type: 'Service' | 'Controller' | 'Action' }[] {
  const actions: string[] = [];
  for (const [controller, handlers] of Object.entries(controllers)) {
    for (const handler of handlers) {
      actions.push(`${service}.${controller}.${handler}`);
    }
  }
  const uniqueActions = [...new Set(actions)].sort();
  const controllerEntries = [...new Set(uniqueActions.map((a) => a.split('.').slice(0, -1).join('.')))].sort();
  return [
    { name: service, type: 'Service' },
    ...controllerEntries.map((name) => ({ name, type: 'Controller' as const })),
    ...uniqueActions.map((name) => ({ name, type: 'Action' as const })),
  ];
}

const CATALOG: { name: string; type: 'Service' | 'Controller' | 'Action' }[] = [
  // auth — AuthController + UserController (health is @Public, unguarded)
  ...servicePermissions('auth', {
    AuthController: [
      'GetRolePermissions',
      'GetRolePermissionsByRole',
      'GetPermissionReferences',
      'GetRoles',
      'SyncRolePermissions',
      'CreateRolePermission',
      'DeleteRolePermission',
    ],
    UserController: [
      'GetUserByContext',
      'GetManyUsers',
      'SetUserRole',
      'AddUserPermission',
      'DeleteUserPermission',
      'GetUserPermissions',
      'SyncUserPermissions',
    ],
  }),
  // customer — CustomerController
  ...servicePermissions('customer', {
    CustomerController: [
      'getManyCustomers',
      'test',
      'getById',
      'getByMobile',
      'update',
      'remove',
    ],
  }),
  // factor — FactorController + PaymentController
  ...servicePermissions('factor', {
    FactorController: ['GetFactors', 'GetFactorById', 'CreateFactor', 'UpdateFactor', 'DeleteFactor'],
    PaymentController: ['GetPayments', 'GetPaymentById', 'CreatePayment', 'UpdatePayment', 'DeletePayment'],
  }),
  // vehicle — VehicleController + VehicleServiceController
  ...servicePermissions('vehicle', {
    VehicleController: [
      'GetAllVehicles',
      'GetCustomerVehicles',
      'GetVehicleById',
      'CreateVehicle',
      'UpdateVehicle',
      'DeleteVehicle',
    ],
    VehicleServiceController: [
      'GetAllVehicleServices',
      'GetVehicleServicesByVehicleId',
      'GetTechnicianVehicleServices',
      'GetVehicleServiceById',
      'CreateVehicleService',
      'UpdateVehicleService',
      'UpdateTechnicianVehicleServiceStatus',
      'DeleteVehicleService',
    ],
  }),
  // product — TechnicianController + ServiceController
  ...servicePermissions('product', {
    TechnicianController: ['getMany', 'getById', 'create', 'update', 'remove', 'setImage'],
    ServiceController: ['getMany', 'getById', 'create', 'update', 'remove'],
  }),
];

// Role grants (see header). Admin gets every service root; Customer and
// Operator get the subsets described above.
const ROLE_GRANTS: { role: Role; name: string }[] = [
  { role: Role.Admin, name: 'auth' },
  { role: Role.Admin, name: 'customer' },
  { role: Role.Admin, name: 'factor' },
  { role: Role.Admin, name: 'vehicle' },
  { role: Role.Admin, name: 'product' },
  { role: Role.Customer, name: 'customer' },
  { role: Role.Customer, name: 'vehicle.VehicleController.GetCustomerVehicles' },
  { role: Role.Customer, name: 'vehicle.VehicleServiceController.GetAllVehicleServices' },
  { role: Role.Customer, name: 'product.ServiceController.getMany' },
  { role: Role.Customer, name: 'product.TechnicianController.getMany' },
  { role: Role.Technician, name: 'vehicle.VehicleServiceController.GetTechnicianVehicleServices' },
  { role: Role.Technician, name: 'vehicle.VehicleServiceController.UpdateTechnicianVehicleServiceStatus' },
  { role: Role.Operator, name: 'factor' },
  { role: Role.Operator, name: 'vehicle' },
  { role: Role.Operator, name: 'product' },
];

async function main(): Promise<void> {
  // 1. Global permission catalog (upsert; the runtime sync keeps it current).
  for (const permission of CATALOG) {
    await prisma.permissionReference.upsert({
      where: { name: permission.name },
      update: { type: permission.type },
      create: { name: permission.name, type: permission.type },
    });
  }
  console.log(`[seed] permission catalog: ${CATALOG.length} entries upserted`);

  // 2. Role grants (replace the seeded roles' grants wholesale; the seed is
  //    the baseline for these roles).
  const seededRoles: Role[] = [Role.Admin, Role.Customer, Role.Operator, Role.Technician];
  await prisma.rolePermission.deleteMany({ where: { role: { in: seededRoles } } });
  await prisma.rolePermission.createMany({
    data: ROLE_GRANTS.map((g) => ({ role: g.role, permissionName: g.name })),
  });
  console.log(`[seed] role grants: ${ROLE_GRANTS.length} rows across ${seededRoles.join(', ')}`);

  if (process.env.SEED_DEMO_DATA === '1') {
    await prisma.user.upsert({
      where: { id: DEMO_CUSTOMER.id },
      update: { mobile: DEMO_CUSTOMER.mobile, role: Role.Customer, isCustomer: true },
      create: { ...DEMO_CUSTOMER, role: Role.Customer, isCustomer: true },
    });
    console.log(`[seed] demo customer user ${DEMO_CUSTOMER.id} (${DEMO_CUSTOMER.mobile})`);
  }

  console.log('[seed] auth database seeded');
  console.log('[seed] NOTE: the bootstrap admin USER is created at service boot');
  console.log('[seed] from SEED_ADMIN_MOBILE (see seed.service.ts) with');
  console.log('[seed] isCustomer=false; it becomes a customer at its first OTP login');
}

main()
  .catch((e) => {
    console.error('[seed] failed:', e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
