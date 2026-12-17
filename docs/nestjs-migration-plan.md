# NestJS Migration Plan — Converting the Non‑Nest Services

Branch: `feat/nestjs-migration-plan` (created from `dev` @ `33a5d02`)
Date: 2026-12-17

## 1. Goal & Scope

Goal: convert every remaining non‑NestJS backend service to NestJS 11, so the whole platform runs one framework, one DI pattern and one set of shared building blocks (`@car-repair/nest`), without changing any external contract (paths, payloads, status codes, queue/exchange names, permission strings).

In scope (5 services):

| Service | Today | LOC (src, no tests) | NestJS? |
| --- | --- | --- | --- |
| `services/auth` | Fastify 5 + TypeBox + raw amqp-connection-manager + Redis | ~2.4k | No |
| `services/vehicle` | Fastify 5 + TypeBox + bee-queue + raw RMQ + node-cron | ~2.5k | No |
| `services/factor` | Express 4 + Zod + bee-queue + raw RMQ + node-cron | ~1.9k | No |
| `services/notification` | No HTTP server; nodemailer + bee-queue + raw RMQ + node-cron | ~0.7k | No |
| `services/gateway` | Fastify 5 proxy (`@fastify/reply-from`), JWT verify, header injection | ~0.25k | No |

Out of scope (already NestJS 11, act as the reference pattern):

- `services/customer` — Express adapter; `main.ts` bootstrap with global `ValidationPipe`, `AllExceptionsFilter`, `APP_GUARD` = subclass of shared `BaseAuthGuard`; module layout `customer-module/` + `infrastructure-modules/` (rmq/queue/cron/event-box/prisma/auth).
- `services/product` — Fastify adapter (`FastifyAdapter`), same module layout (`serivce-module`, `technician-module`).

Also in scope but follow-up: `packages/nest` extensions needed by the migrated services (§4); `Dockerfile`s, `compose*.yaml`, env templates, nginx and client are untouched.

## 2. North‑Star: Target architecture per service

Standard module skeleton for every converted service (mirrors `customer`/`product`):

```
services/<name>/
  src/
    main.ts                     # NestFactory bootstrap + permission registration
    app.module.ts               # ConfigModule.forRoot + infra modules + domain modules
    common/                      # config/app.config.ts, guards/auth.guard.ts, filters, utils
    infrastructure-modules/
      prisma-module/            # PrismaService (onModuleInit connect, enableShutdownHooks)
      rmq-module/               # @golevelup/nestjs-rabbitmq, publisher service, consumers
      queue-module/             # Bull queues + workers (@nestjs/bull)
      cron-module/              # @nestjs/schedule + CronLockService
      event-box-module/         # InboxEventRepository / OutboxEventRepository
      auth-module/              # AuthService (permission catalog, role-grant lookup)
    <name>-module/              # controllers + services + DTOs (the HTTP/domain layer)
```

Key decisions (apply to all five):

1. **Adapter choice**: keep the per-service HTTP semantics.
   - `auth`, `vehicle`, `gateway`: `FastifyAdapter` (the legacy fastify instances set `caseSensitive: false`; auth also sets `ignoreTrailingSlash: true` — carry both flags into the adapter, see §6.1 per service).
   - `factor`: `@nestjs/platform-express` (drop-in for today's Express).
   - `notification`: no HTTP adapter needed for domain work, but keep a minimal one for `/health` (§6.4) since compose/monitoring may need it.
2. **Validation**: TypeBox (`@sinclair/typebox`), Zod, and Fastify JSON-schema route schemas are replaced by `class-validator` DTOs validated by the global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` — exactly as `customer` does in `main.ts`. Number coercions that Fastify's AJV did implicitly must become explicit `@Type(() => Number)` / custom `NumberPipe` (already in `@car-repair/nest`).
3. **Authorization**: every service keeps the **exact same permission strings** it publishes today. The Fastify/Express per-route `auth: { permission }` / `useAuth(...)` config maps to controller-level guard derivation: `BaseAuthGuard.buildRequiredPermission(controllerName, handlerName)` derives `service.ControllerName.handlerName`. This only works if the new Nest controller/handler names equal the current permission strings' segments — see §3 and per-service route tables (§6).
4. **RMQ**: raw `amqp-connection-manager` + hand-rolled setup/consumer/publisher code is replaced by `@golevelup/nestjs-rabbitmq` (`RabbitMQModule.forRootAsync` + `@RabbitSubscribe` / `amqpConnection.request` for RPC), preserving queue names, routing keys, bindings, retry/DLQ topology (`generateQueueRetryConfig`, 60s TTL retry queue + DLQ) and inbox dedupe (`messageId` insert-if-absent).
5. **Queues**: bee-queue is replaced by Bull (`@nestjs/bull`) — same Redis, same queue names (Bull stores jobs in Redis under `bull:<name>` keys; the queue names stay identical, only the Redis key prefix changes, which is fine since queues are drained per service). Handlers keep the same job payloads and status transitions (`Pending -> Handled | Error` on `InboxEvent`).
6. **Cron**: node-cron strings are carried over 1:1 into `@nestjs/schedule` (`EVERY_10_SECONDS = "*/10 * * * * *"` is a 6-field expression; `@nestjs/schedule`'s `Cron` decorator expects 6-field cron too, so this maps directly).
7. **Config**: `ConfigModule.forRoot({ isGlobal: true, load: [appConfig], validationSchema })` with a `joi` schema per service, replacing `@car-repair/config`'s imperative `validateConfig`. Keep env var names identical (`HTTP_HOST/HTTP_PORT`, `DATABASE_URL`, `RABBITMQ_URL`, `REDIS_HOST/PORT/PASSWORD`, `JWT_*`, `MAIL_*`, `SEED_ADMIN_MOBILE`, `OTP_FIXED_CODE`).
8. **Build**: `nest build` (nest-cli.json, deleteOutDir: true) replacing `tsc`; the dist layout changes (`dist/src/main.js` as in customer). Dockerfile.dev/prod CMD updates accordingly (`node dist/src/main.js`). Keep `prisma.config.ts` + generated client at the same relative path (`src/infrastructure/database/generated/prisma` for the four old services — note customer uses `src/generated/prisma`; product same as customer).

## 3. The cross-service contracts that must NOT change

These are the compatibility invariants. Breaking any of them breaks gateway routing, the client, or sibling services at runtime. Every PR must keep them byte-identical:

### 3.1 Gateway wire contract (`services/gateway/src/routes.ts`)

- Wildcard proxy: `/{service-name}/*` → strips prefix, verifies JWT, injects `x-user-id`, `x-user-role`, `x-user-permissions` (JSON string), strips any client-supplied identity headers.
- Public auth routes: `POST /Auth-Api/Auth/{SendOtp,VerifyOtp,Refresh}` (with and without trailing slash) forwarded without JWT.
- Swagger proxy: `GET /api-docs/{service-name}/swagger.json` → `${base}/json`. **Today only the Fastify services serve `/json` via `@fastify/swagger`;** `customer` and `product` (NestJS) set up no Swagger at all, so those docs pages are already missing. `@nestjs/swagger` defaults its JSON document to `/api-docs-json`, so each converted service must explicitly configure `jsonDocumentUrl: '/json'` to keep the gateway's proxy target unchanged. Adding Swagger to customer/product is a consistency follow-up (PR-6), not blocking.
- Service registry: `Auth-Api → :3024, Vehicle-Api → :3021, Factor-Api → :3022, Customer-Api → :3023, Product-Api → :3025 (Service-Api → product too), Notification-Api → :3026, gateway :3000`.

### 3.2 Permission strings (auth service catalog)

Each service publishes `{ name, type: Service|Controller|Action }` to `auth.api-permission.sync` at boot (derivePermissionList). The exact strings today:

- auth: `auth.AuthController.{GetRolePermissions,GetRolePermissionsByRole,GetPermissionReferences,GetRoles,SyncRolePermissions,CreateRolePermission,DeleteRolePermission}` and `auth.UserController.{GetManyUsers,SetUserRole,AddUserPermission,DeleteUserPermission,GetUserPermissions,SyncUserPermissions}` + public/authenticatedOnly routes (SendOtp, VerifyOtp, Refresh, Logout, GetUserByContext).
- vehicle: `vehicle.VehicleController.{GetAllVehicles,GetCustomerVehicles,GetVehicleById,CreateVehicle,UpdateVehicle,DeleteVehicle}`, `vehicle.VehicleServiceController.{GetAllVehicleServices,GetVehicleServicesByVehicleId,GetVehicleServiceById,CreateVehicleService,UpdateVehicleService,DeleteVehicleService}`.
- factor: `factor.FactorController.{GetFactors,GetFactorById,CreateFactor,UpdateFactor,DeleteFactor}`, `factor.PaymentController.{GetPayments,GetPaymentById,CreatePayment,UpdatePayment,DeletePayment}`.
- notification: no HTTP routes → publishes no permissions.
- customer/product already use the derived naming (`customer.CustomerController.*`, `service.*`) and must not be touched.

**Mapping rule**: a legacy route with `auth: { permission: "vehicle.VehicleController.GetAllVehicles" }` becomes a Nest controller named `VehicleController` with a handler named `GetAllVehicles` — the `APP_GUARD` then derives the identical string automatically. The `auth: { authenticatedOnly: true }` routes (auth's `Logout`, `GetUserByContext`) have no permission; they need `@car-repair/nest` support (§4 item 1).

### 3.3 RMQ topology (exchange `app_exchange`, direct)

Per-service queue/bindings that must be preserved exactly:

- **auth** consumes: `auth.api-permission.sync` ← everything the services publish (auth stores the global catalog). auth publishes: `auth.api-user.create` (VerifyOtp → user creation, seed), `auth.api-role.permission.{create,delete}`.
- **vehicle** consumes `vehicle.api-customer.{create,update}`, `vehicle.api-service.{create,update}`, `vehicle.api-technician.{create,update}`, `vehicle.api-role.permission.{create,delete}` (routing keys `customer.api-customer.*`, `service.api-service.*`, `service.api-technician.*`, `auth.api-role.permission.*`). vehicle also acts as an RPC **client**: it publishes requests to `factor.api-rpc` with header `x-rpc-key: factor.create` and waits on an exclusive reply queue; factor answers.
- **factor** consumes `factor.api-customer.{create,update}`, `factor.api-service.{create,update}`, `factor.api-vehicle.service.{create,update}` (routing keys from the publishing services: `customer.api-customer.*`, `service.api-service.*`, `service.api-vehicle.service.*`), plus RPC server on `factor.api-rpc` (`x-rpc-key: factor.create`).
- **notification** consumes `notification_email_verification`, `notification_email_welcome` (durable, on the default exchange — asserted via `assertQueue` only, not bound to `app_exchange`; producers send directly to the queue). NOTE: no in-repo producer publishes to these queues today. Open question flagged in §8.
- Every consumer queue today has the retry/DLQ pattern: `<queue>-retry` (TTL 60s, DLX→`<queue>-dlq`) and `<queue>-dlq` bound to the exchange. The golevelup config in customer (`generateQueueRetryConfig` + `generateQueueConfig`) produces the same topology declaratively and must be reused.
- Dead-letter handling: today a failed consumer `catch` → log + `channel.ack` (poison messages are dropped). The Nest version must not change this (do not silently introduce NACK/requeue storms).
- Inbox dedupe: `InboxEvent` insert-if-absent by `messageId` before the handler runs (vehicle/factor/notification all do this via `RabbitMQInboxHandler.handle`).

### 3.4 HTTP paths (case-sensitive to the client!)

The Next.js client calls through the gateway using exact casing (e.g. `client/src/lib/features/vehicle/vehicle-api.ts` uses `SERVICE_DOMAIN = "Vehicle-Api"`). The full external HTTP surface, extracted from `services/*/src/routes/*.ts`:

- Auth-Api (prefixes `/Auth`, `/Users`): `POST /Auth/SendOtp`, `POST /Auth/VerifyOtp`, `POST /Auth/Refresh`, `POST /Auth/Logout` (authenticated), `GET /Users` (own context), `GET /Users/Admin`, `POST /Users/:id/SetRole`, `POST /Users/:id/AddUserPermission`, `DELETE /Users/:id/DeleteUserPermission`, `GET /Users/:id/GetUserPermissions`, `PUT /Users/:id/SyncUserPermissions`, `GET /Auth/RolePermissions`, `GET /Auth/RolePermissions/Role/:role`, `GET /Auth/PermissionReferences`, `GET /Auth/Roles`, `PUT /Auth/RolePermissions`, `POST /Auth/RolePermissions`, `DELETE /Auth/RolePermissions/:id`.
- Vehicle-Api (prefixes `/Vehicles`, `/VehicleServices`): `GET /Vehicles`, `GET /Vehicles/CustomerVehicles`, `GET /Vehicles/:id`, `POST /Vehicles`, `PUT /Vehicles/:id`, `DELETE /Vehicles/:id`, `GET /VehicleServices`, `GET /VehicleServices/Vehicle/:id`, `GET /VehicleServices/:id`, `POST /VehicleServices`, `PUT /VehicleServices/:id`, `DELETE /VehicleServices/:id`.
- Factor-Api (prefixes `/factors`, `/payments`): `GET /factors`, `GET /factors/:id`, `POST /factors`, `PUT /factors/:id`, `DELETE /factors/:id`, `GET /payments`, `GET /payments/:id`, `POST /payments`, `PUT /payments/:id`, `DELETE /payments/:id`.
- Notification-Api: no HTTP domain routes today (an optional `/health` is added by the migration, §6.4).

Per-route method/permission mapping for each service is in §6; the route files listed there are the source of truth when writing the PRs.

### 3.5 Auth's login response & tokens

`auth.service.ts` mints access + refresh tokens; the client refresh flow (`base-api-client.ts`) posts `POST Auth-Api/Auth/Refresh` with the refresh token. The exact response shape must be verified against `schemas/auth/response/*` during the auth PR and preserved exactly. Keep the JWT secrets/claims shape (`userId`, `role`, `permissions`) identical so the gateway keeps verifying them.

### 3.6 Cross-service RPC (vehicle → factor)

vehicle's `rmq-rpc-client.ts` (correlation-id + exclusive reply queue, timeout) maps to `amqpConnection.request` in golevelup — but note golevelup's `request` does **not** use the `x-rpc-key` header convention; factor's current RPC server dispatches on `msg.properties.headers["x-rpc-key"]`. Either factor's Nest RPC handler keeps reading that header, or vehicle's Nest publisher writes it. Decision: **migrate factor to `RabbitRPC` decorator** (golevelup native pattern, as customer's `@RabbitRPC({ exchange, routingKey, queue })` demo shows) and **migrate vehicle's client to `amqpConnection.request({ exchange: 'app_exchange', routingKey: 'factor.create', payload })`** — this keeps the exchange/routing-key contract but changes the wire format (golevelup `request` uses `replyTo` + `correlationId` which is the same mechanics the hand-rolled client uses). Since both sides are migrated in the same release train (§7), the wire format change is safe; keep `factor.api-rpc` queue name and `factor.create` routing key.

### 3.7 Queue/cron/DB contracts

- bee-queue job payloads (e.g. factor: `vehicle.event_customer_create` etc. carrying the InboxEvent row) → Bull jobs with identical names/semantics.
- `InboxEvent` status transitions and the every-10s inbox sweep cron (`CRON_JOB_INBOX`, `EVERY_10_SECONDS`) carry over 1:1.
- Prisma models and generated client paths do not change; `prisma db push --accept-data-loss` at boot stays (per Dockerfile CMD).

## 4. `packages/nest` extensions needed first (PR-0)

Migrating without these will force per-service duplication or break the contracts:

1. **`authenticatedOnly` support in `BaseAuthGuard`** — today only Fastify plugins support "identity without permission" (auth's `Logout`, `GetUserByContext`). Add an `@AuthenticatedOnly()` decorator (metadata key `authenticated_only`) checked in `BaseAuthGuard.canActivate`: skip permission derivation, require only `x-user-id` presence. Small, purely additive, unit-testable in `packages/nest`.
2. **`jsonDocumentUrl: '/json'` guidance**: not a package change — handled per service in `main.ts` via `@nestjs/swagger` `jsonDocumentUrl` option (§3.1).
3. **`PermissionCatalogService` (optional, recommended)**: today each service hand-rolls `setupPermissions` (sync to local DB + publish `auth.api-permission.sync`). A shared injectable that takes the controller list, derives `{Service, Controller, Action}` via `derivePermissionList`, syncs locally, publishes once at boot — reduces 5 copies of the same logic. Optional; each service can keep its local `auth-module/AuthService` copy initially.

## 4.5 Shared-library audit (cleanup opportunities)

During recon I noticed several declared-but-unused dependencies: `rate-limiter-flexible` in `vehicle`/`factor`, `helmet` in `factor`, `poolifier` in `notification`, and `@fastify/autoload`/`@fastify/env` in `vehicle`. (`jsonwebtoken` in auth **is** used — `token.service.ts` signs tokens with it while `@fastify/jwt` only verifies — so it stays.) The migration PRs are a good moment to drop dead dependencies, but only after grep-verifying zero imports; each service PR includes a "dead deps" check step.

## 5. Migration strategy

**Strangler-fig at the service boundary, one service per PR, in this order:**

```
PR-0  packages/nest: @AuthenticatedOnly + (optional) PermissionCatalogService
PR-1  notification  (smallest, no HTTP, no permissions → lowest risk; validates rmq/queue/cron modules)
PR-2  factor         (Express→Nest express adapter; bee-queue→Bull; RPC server → RabbitRPC;)
PR-3  vehicle        (Fastify→Nest Fastify adapter; TypeBox→DTOs; RPC client → amqpConnection.request; biggest route surface)
PR-4  auth           (login flow = highest blast radius; Redis OTP store, permission catalog owner; do last)
PR-5  gateway        (Fastify proxy → Nest FastifyAdapter; keep proxy semantics byte-identical; last because least code but max traffic)
PR-6  follow-ups     (@nestjs/swagger everywhere incl. customer/product; drop @car-repair/config validateConfig; centralize NumberPipe etc.)
PR-7  cleanup        (delete dead deps; optional move of per-service common/ utils into packages/nest)
```

Rationale for the order: each PR lands on `dev` behind the same gateway and the same wire contracts, so a half-migrated stack keeps working. Notification goes first because it is 0.7k LOC with zero HTTP routes and zero permissions — a contained exercise of the rmq/queue/cron module patterns. Factor is second (its Zod validation is closer to class-validator than TypeBox, and it has no swagger to preserve). Vehicle is third (largest surface + the RPC client). Auth goes fourth because every other service depends on its permission catalog and the login flow — highest blast radius, so it lands once the module patterns are proven. Gateway is last: smallest codebase but on the critical path of every request.

**Per-service PR definition of done** (checklist in every PR):

1. `npm run build` + `typecheck` + `lint` pass in the service.
2. Route inventory diff: every old route (path, method, permission) exists in the new controller; no route regressions (script: `scripts/verify-routes.mjs`, landed with PR-1).
3. Permission catalog publish at boot produces byte-identical `{name,type}` list as before (diff `auth`'s Permission table or a captured JSON).
4. `compose.dev.yaml` boots; login → customer list → vehicle list → factor list E2E smoke (or the `dev:local` flow) works through the gateway.
5. RMQ: after boot, `rabbitmqctl list_queues` shows same queue names/bindings; inbox dedupe still works (publish a duplicate `messageId`).
6. Queue/cron: inbox sweep moves `Pending → Handled` within ~10s; Bull UI not required.
7. Swagger: `GET /api-docs/<name>/swagger.json` through the gateway still returns a document (with `jsonDocumentUrl: '/json'`).
8. Dockerfile.dev CMD uses `npm run dev` (`nest start --watch`), Dockerfile.prod CMD `node dist/src/main.js`.
9. Dead-dependency removal verified by grep (§4.5).
10. Any behavior change beyond framework swap is listed in the PR description.

## 6. Per-service migration details

### 6.1 auth (Fastify → NestJS + FastifyAdapter)

- **Adapter**: `NestFastifyApplication` via `FastifyAdapter({ caseSensitive: false, ignoreTrailingSlash: true })` — both flags are set on the legacy fastify instance in `server.ts`. The gateway registers its public auth routes both with and without trailing slash explicitly, and auth's `ignoreTrailingSlash: true` makes `Auth/SendOtp/` hit the same handler as `Auth/SendOtp`; keep it.
- **Modules**: AuthModule (domain) + infra modules: PrismaModule, RmqModule (consumer for permission.sync), CacheModule (Redis for OTP store), plus a small scheduled service for refresh-token pruning (`@Interval(6 * 60 * 60 * 1000)` via `@nestjs/schedule`, replacing `setInterval(...).unref()` in `index.ts`).
- **Routes** (from `routes/auth.route.ts`, `routes/user.route.ts` — all under the service root, prefixes `/Auth` and `/Users`):

| Method | Path | Permission / guard | Notes |
| --- | --- | --- | --- |
| POST | `/Auth/SendOtp` | public | 204 on success |
| POST | `/Auth/VerifyOtp` | public | returns tokens + user |
| POST | `/Auth/Refresh` | public | token rotation |
| POST | `/Auth/Logout` | authenticatedOnly | revokes caller's refresh token |
| GET | `/Users` | authenticatedOnly | user's own context (`GetUserByContext`) |
| GET | `/Users/Admin` | `auth.UserController.GetManyUsers` | admin listing |
| POST | `/Users/:id/SetRole` | `auth.UserController.SetUserRole` | |
| POST | `/Users/:id/AddUserPermission` | `auth.UserController.AddUserPermission` | |
| DELETE | `/Users/:id/DeleteUserPermission` | `auth.UserController.DeleteUserPermission` | |
| GET | `/Users/:id/GetUserPermissions` | `auth.UserController.GetUserPermissions` | |
| PUT | `/Users/:id/SyncUserPermissions` | `auth.UserController.SyncUserPermissions` | |
| GET | `/Auth/RolePermissions` | `auth.AuthController.GetRolePermissions` | |
| GET | `/Auth/RolePermissions/Role/:role` | `auth.AuthController.GetRolePermissionsByRole` | |
| GET | `/Auth/PermissionReferences` | `auth.AuthController.GetPermissionReferences` | |
| GET | `/Auth/Roles` | `auth.AuthController.GetRoles` | |
| PUT | `/Auth/RolePermissions` | `auth.AuthController.SyncRolePermissions` | |
| POST | `/Auth/RolePermissions` | `auth.AuthController.CreateRolePermission` | |
| DELETE | `/Auth/RolePermissions/:id` | `auth.AuthController.DeleteRolePermission` | |

> Path-join check: Fastify prefix `/Users/` + route `"Admin"` → `/Users/Admin`; Nest `@Controller('Users')` + `@Get('Admin')` → `/Users/Admin`. Same for `:id/SetRole` etc. The `auth: { authenticatedOnly: true }` routes (`GET /Users`, `POST /Auth/Logout`) need `@AuthenticatedOnly()` from PR-0.

- **Redis OTP store** (`infrastructure/cache/otp-store.ts`): wrap `cacheClient` in an injectable `RedisService` (provided by a small `CacheModule`), keeping the exact key schema: `otp:{mobile}` (active code), `otp:cd:{mobile}` (resend cooldown), `otp:send:{mobile}` (sliding send window), `otp:att:{mobile}` (failed verify attempts). All TTLs from `OTP_POLICY` stay identical.
- **Permission catalog**: auth is the **owner** of the global permission catalog (`Permission`, `RolePermission`, `UserPermission` tables). The other services publish their catalogs to `auth.api-permission.sync`, and auth consumes them into its DB. Auth's own route permissions are seeded directly via `authService.publishOwnPermissions` — it calls `derivePermissionList("auth", collectedRoutePermissions)` and writes to its own DB (no RMQ hop needed; it IS the DB owner). In Nest, mirror customer's pattern: `authService.addControllerPermissions(...)` for each controller, then `setupPermissions()` in `main.ts`.

- **Refresh-token pruning**: `setInterval` 6h → `@Interval(6 * 60 * 60 * 1000)` in a small scheduled service; keep the non-blocking semantics (legacy `.unref()` means pruning must never hold the process open or crash it — errors are logged, not thrown).
- **Seed admin**: `SEED_ADMIN_MOBILE` seeding stays best-effort in `main.ts` try/catch (must not take down login).
- **Env**: identical names (see §2.7): `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET`, `OTP_FIXED_CODE`, `SEED_ADMIN_MOBILE` as today.

- **Drop** `@fastify/swagger`/`swagger-ui` in favor of `@nestjs/swagger` with `jsonDocumentUrl: '/json'`.
- **Dead deps to drop**: `rate-limiter-flexible` (declared, never imported), plus `helmet` (same). `jsonwebtoken` is NOT dead here — `token.service.ts` uses it to sign tokens — it carries over.

### 6.2 vehicle (Fastify → NestJS + FastifyAdapter)

- **Adapter**: `FastifyAdapter({ caseSensitive: false })` (legacy server.ts sets this), keep `ignoreTrailingSlash` default.
- **Modules**: VehicleModule + VehicleServiceModule (domain) + infra: Prisma, Rmq, Queue(Bull), Cron, EventBox, Auth.
- **Routes** (from `routes/vehicle.route.ts` and `routes/vehicle-service.route.ts`, prefixes `/Vehicles` and `/VehicleServices`; plus `/Test` public routes — recommend dropping the `/Test` module in the migration PR since it's scaffold noise, but call the removal out explicitly in the PR):

| Method | Path | Permission |
| --- | --- | --- |
| GET | `/Vehicles` | `vehicle.VehicleController.GetAllVehicles` |
| GET | `/Vehicles/CustomerVehicles` | `vehicle.VehicleController.GetCustomerVehicles` |
| GET | `/Vehicles/:id` | `vehicle.VehicleController.GetVehicleById` |
| POST | `/Vehicles` | `vehicle.VehicleController.CreateVehicle` |
| PUT | `/Vehicles/:id` | `vehicle.VehicleController.UpdateVehicle` |
| DELETE | `/Vehicles/:id` | `vehicle.VehicleController.DeleteVehicle` |
| GET | `/VehicleServices` | `vehicle.VehicleServiceController.GetAllVehicleServices` |
| GET | `/VehicleServices/Vehicle/:id` | `vehicle.VehicleServiceController.GetVehicleServicesByVehicleId` |
| GET | `/VehicleServices/:id` | `vehicle.VehicleServiceController.GetVehicleServiceById` |
| POST | `/VehicleServices` | `vehicle.VehicleServiceController.CreateVehicleService` |
| PUT | `/VehicleServices/:id` | `vehicle.VehicleServiceController.UpdateVehicleService` |
| DELETE | `/VehicleServices/:id` | `vehicle.VehicleServiceController.DeleteVehicleService` |

The permission constants in `services/vehicle/src/infrastructure/auth/permissions.ts` are the source of truth when writing the PR.

- **RMQ consume** (via `@RabbitSubscribe`): `vehicle.api-customer.{create,update}`, `vehicle.api-service.{create,update}`, `vehicle.api-technician.{create,update}`, `vehicle.api-role.permission.{create,delete}` with the routing keys listed in §3.3. **Keep the InboxEvent relay pattern**: RMQ consumer writes the InboxEvent row (dedupe by `messageId`), a cron every 10s sweeps `Pending` rows into Bull jobs, handlers apply the change and mark `Handled`. This relay is the durability story (acking RMQ before the DB write would lose events on crash). The cron sweep becomes `@Cron("*/10 * * * * *")` + `CronLockService`.
- **RPC client** (vehicle → factor): `RmqRpcClient` → `amqpConnection.request({ exchange: RMQ_EXCHANGE, routingKey: 'factor.create', payload })` with the legacy 10s timeout preserved. Wire-compatible upgrade since factor migrates in the same train (§3.6).
- **Queue**: 8 bee-queues → Bull queues with names preserved: `vehicle.event-customer.{create,update}`, `vehicle.event-service.{create,update}`, `vehicle.event-technician.{create,update}`, `vehicle.event-role.permission.{create,delete}` (from `queue-config.ts`).
- **Cron**: single job `CRON_JOB_INBOX` @ `EVERY_10_SECONDS` → `@Cron("*/10 * * * * *")` + lock.
- **Swagger**: `@nestjs/swagger` + `jsonDocumentUrl: '/json'`.

### 6.3 factor (Express → NestJS + Express adapter)

- **Adapter**: plain `@nestjs/platform-express` (matches today's Express).
- **Modules**: FactorModule + PaymentModule (domain) + infra: Prisma, Rmq, Queue(Bull), Cron, EventBox, Auth.
- **Routes** (from `routes/factor-route.ts`, `routes/payment-route.ts`; Express mounts `app.use('/factors', ...)`, `app.use('/payments', ...)`; controllers `FactorController`, `PaymentController`):

| Method | Path | Permission |
| --- | --- | --- |
| GET | `/factors` | `factor.FactorController.GetFactors` |
| GET | `/factors/:id` | `factor.FactorController.GetFactorById` |
| POST | `/factors` | `factor.FactorController.CreateFactor` |
| PUT | `/factors/:id` | `factor.FactorController.UpdateFactor` |
| DELETE | `/factors/:id` | `factor.FactorController.DeleteFactor` |
| GET | `/payments` | `factor.PaymentController.GetPayments` |
| GET | `/payments/:id` | `factor.PaymentController.GetPaymentById` |
| POST | `/payments` | `factor.PaymentController.CreatePayment` |
| PUT | `/payments/:id` | `factor.PaymentController.UpdatePayment` |
| DELETE | `/payments/:id` | `factor.PaymentController.DeletePayment` |

The permission constants in `services/factor/src/infrastructure/auth/permissions.ts` are the source of truth when writing the PR.

- **Validation**: Zod schemas (`schemas/factor/request/*`) → class-validator DTOs; `use-validate` middleware → global `ValidationPipe`.
- **RMQ**: consume `factor.api-customer.{create,update}`, `factor.api-service.{create,update}`, `factor.api-vehicle.service.{create,update}`. Routing keys come from the publishing services: customer publishes `customer.api-customer.{create,update}`; product publishes `service.api-service.{create,update}` and `service.api-vehicle.service.{create,update}` (see §3.3). Consume via `@RabbitSubscribe` + inbox relay.
- **RPC server**: `RabbitMQRPCServer` on `factor.api-rpc` (`x-rpc-key: factor.create`) → `@RabbitRPC({ exchange: 'app_exchange', routingKey: 'factor.create', queue: 'factor.api-rpc' })` handler calling `factorService.create`. `RabbitRPC` dispatches on routing key instead of the custom header, so the wire format changes — safe because both sides migrate in the same train (§3.6). Preserve the legacy `messageTtl: 10000` via the queue options in the golevelup module config.
- **Queue**: 4 bee-queues → Bull, names preserved from `queue-config.ts` (`vehicle.event_customer_create`, `vehicle.event_customer_update`, `vehicle.event_service_create`, `vehicle.event_service_update`). These names are factor-local Redis queues despite the `vehicle.` prefix (copy-paste origin, see §8 item 14). They do not collide with vehicle's own Bull queues because the strings differ (`vehicle.event_customer_create` vs `vehicle.event-customer.create`), so keep Bull's default `bull:` prefix and the current names — no rename, no custom prefix.
- **Cron**: `CRON_JOB_INBOX` @ `EVERY_10_SECONDS` → `@Cron` + lock; sweeps InboxEvent Pending → Bull job.
- **Swagger**: today factor has **no** swagger (no `@fastify/swagger` import in server.ts — Express) → adding `@nestjs/swagger` is optional; do it for consistency (`jsonDocumentUrl: '/json'`).
- **Dead deps**: `helmet`, `rate-limiter-flexible` declared but never imported → drop in this PR after grep.

### 6.4 notification (worker → NestJS app, minimal HTTP)

- No HTTP today. Keep it that way + add a minimal Nest app with a public `GET /health` endpoint (status OK + timestamp, same shape as the other services' health routes). It is additive, not a contract change: through the gateway the wildcard requires JWT, so `/health` stays private there, but direct access on `:3026/health` gives Docker/monitoring a probe target.
- **Modules**: `PrismaModule`, `RmqModule` (consume `notification_email_verification`, `notification_email_welcome`), `QueueModule` (Bull queues named as today: `email_verification`, `email_welcome`), `CronModule` (inbox sweep every 10s, `@Cron("*/10 * * * * *")` + lock), `EmailModule` (nodemailer transporter + Handlebars templates from `handlebars/verification-email.hbs` and `handlebars/welcome-email.hbs`). The legacy cron+queue pattern (RMQ consumer writes InboxEvent → cron sweeps Pending rows → Bull job → email handler → mark Handled) is preserved end to end.
- **Open question** (§8): no in-repo producer publishes to `notification_email_verification` / `notification_email_welcome` today. The queues exist, consumers exist, templates exist (welcome, verification) — the producer was presumably planned (auth send/verify flow should trigger emails) but is not in the code. The migration keeps the consumers/topology as-is; wiring the producer is explicitly out of scope.

### 6.5 gateway (Fastify proxy → NestJS FastifyAdapter)

- **Adapter**: `FastifyAdapter` with `caseSensitive: false` (from legacy fastify options `routerOptions: { caseSensitive: false }`).
- **Structure**: a single `GatewayModule` with `ProxyService` (registers `@fastify/reply-from` on the underlying fastify instance, same SERVICES registry, same wildcard routes `/{service}/*` with `preValidation` JWT auth → identity header injection, same public auth routes with/without trailing slash, same swagger proxy `/api-docs/{name}/swagger.json` → `${base}/json`).
- Keep `serviceProxyPlugin` semantics byte-identical: `stripUserHeaders` + `identityHeaders` + 503 on upstream down, 502 on swagger upstream error.
- JWT: `@fastify/jwt` decorated `app.auth` → in Nest, keep the same plugin on the raw fastify instance (register via `app.register(fastifyJwt, ...)` and a `preValidation` hook) — the gateway is a thin proxy; porting it to Nest is cosmetic; the real value is uniformity + `ConfigModule` for env. Minimal changes otherwise.
- **Risk note**: the gateway is on the critical path of every request — land it last, behind the same E2E smoke.
- 3021..3026 ports and the SERVICES registry stay identical.

## 7. Execution schedule & effort

Realistic single-contributor estimates (design+code+tests+compose E2E per PR):

| PR | Scope | Est. |
| --- | --- | --- |
| PR-0 | `@AuthenticatedOnly` + tests in packages/nest | 0.5 day |
| PR-1 | notification | 1–1.5 days |
| PR-2 | factor | 2–3 days |
| PR-3 | vehicle | 3–4 days |
| PR-4 | auth | 4–5 days |
| PR-5 | gateway | 1 day |
| PR-6/7 | swagger everywhere, cleanup, dead deps | 1–2 days |
| **Total** | | **~2.5–3 weeks** focused work |

Total ≈ 2.5–3 weeks for a contributor familiar with both stacks; add +50–100% if learning NestJS alongside.

Branching: each PR branches from latest `dev`; the plan branch `feat/nestjs-migration-plan` carries only this document (+ possibly `scripts/verify-routes.mjs`). Do not merge the converted services in one big-bang; each service PR is independently deployable (compose.dev builds per-service images, so a half-migrated stack runs fine — gateway contracts are stable throughout).

## 8. Risks & open questions

1. **`authenticatedOnly` gap in BaseAuthGuard** — must land in PR-0 or auth's `Logout`/`GetUserByContext` cannot migrate without weakening security. Mitigated by the additive decorator.
2. **Permission-string drift**: the whole guard model derives strings from controller/handler names. If a Nest handler is renamed (e.g. `GetManyCustomers` vs `GetManyUsers`), the permission silently changes and admins lose grants. Mitigation: per-PR route/permission inventory diff (§5 checklist item 2) and the derive-then-publish boot check.
3. **RMQ wire format for RPC**: the legacy vehicle client requires the `x-rpc-key` header (its hand-rolled server silently drops messages without it) while golevelup dispatches on the routing key. Compatibility matrix: old client (sends header) → new golevelup server (ignores header, dispatches on RK) = OK; new client (no header) → old server (requires header) = message silently dropped. Therefore **factor's RPC server must land before or together with vehicle's client** — satisfied by the order PR-2 (factor) → PR-3 (vehicle).
4. **Queue library swap (bee-queue → Bull)**: job payloads/topology identical, but pending bee-queue jobs in Redis at deploy time are abandoned (different key layout). Mitigation: drain or accept loss — these are inbox-relay jobs with Pending InboxEvent rows still recoverable by the cron sweep (the cron re-enqueues, so no data loss; worst case 10s re-sweep). Need one explicit note in PR-2/3: after deploy, the cron sweep back-fills any orphaned inbox rows.
5. **Open question — notification producers**: who publishes `notification_email_verification` / `notification_email_welcome`? No in-repo producer today. Presumably auth's OTP flow should, but auth's code doesn't send to these queues. Out of scope; flag to the repo owner.
6. **Open question — client paths**: `client/src/lib/features/auth/auth-api.ts` and the Users/RolePermissions endpoints — the exact client-called paths must be E2E-validated during the auth PR (the table in §6.1 is from the auth service's route files; the client slice is the consumer).
7. **Open question — swagger /json on Nest**: `@nestjs/swagger` with FastifyAdapter serves the JSON document at `/api-docs-json` by default; the plan is `jsonDocumentUrl: '/json'` so the gateway proxy stays unchanged. Do a quick spike in PR-2 (factor, where Swagger is purely additive) and apply the confirmed pattern to the later services.
8. **`@car-repair/config` retirement**: its `validateConfig` is replaced by ConfigModule+joi per service. Gateway imports only `dotenv`, so it stops using the package naturally. Notification's `loadEnv()` call disappears into `ConfigModule.forRoot`. Keep `packages/config` in the tree until PR-7 verifies nothing else imports it, then retire.
9. **Fastify case-sensitivity**: legacy services set `caseSensitive: false` (auth, vehicle, gateway) — carry the same flag into `FastifyAdapter` to preserve URL matching. Factor's Express router is case-insensitive by default, and Nest's Express adapter keeps that default, so no flag is needed there.
10. **`ignoreTrailingSlash`**: auth sets it true; gateway explicitly registers public routes with AND without `/` to be safe. Keep auth's `ignoreTrailingSlash: true` in the adapter.
11. **Prisma generated-client path**: keep per-service `src/infrastructure/database/generated/prisma` (auth/vehicle/factor/notification) — don't move during migration; moving would churn every import for zero behavior gain. (customer/product use `src/generated/prisma`.) Don't align in this migration.
12. **No CI in the repo** (no `.github/`): per-PR verification is local (`turbo run build/typecheck/test`) + compose.dev E2E. The route/permission inventory diff script becomes the only automated contract guard — land it early (PR-1).
13. **Permission publish at boot**: derivePermissionList publishes at every boot (idempotent upsert into auth's catalog). If a migrating service forgets `setupPermissions()` in main.ts, admins lose permission grants after restart. Checklist item 3 covers it.
14. **factor's `vehicle.event_*` queue names**: these factor-local queues carry customer/service events but are named `vehicle.event_*` (copy-paste origin from vehicle). The name is cosmetic since they are factor's own Redis queues; **do not rename** during migration — renaming abandons any pending jobs for zero gain and enlarges the diff.

## 9. Post-migration cleanup (PR-7, optional)

- Unify per-service `common/utils` (prisma-util, app-utils, error classes) into `packages/nest` where shared.
- Unify `derivePermissionList` copies (auth/vehicle/factor each have one; common has the canonical; customer uses common's + local naming utils).
- Retire `@car-repair/config` if nothing imports it after all services migrate.
- Add `@nestjs/swagger` to customer/product (currently absent → those services' api-docs pages 502 through the gateway today).
- Consider `@nestjs/microservices` ClientProxy for the vehicle→factor RPC instead of golevelup request — optional, keep golevelup (already the established pattern).
- Consider ThrottlerModule for OTP endpoints (auth currently has no rate limiting wired; `rate-limiter-flexible` is a dead dep in vehicle/factor).
- Consider Redis-based distributed cron lock (CronLockService is in-memory per instance; fine at current scale).

## 10. Quick reference: current→target stack matrix

| Concern | auth | vehicle | factor | notification | gateway | → target (all) |
| --- | --- | --- | --- | --- | --- | --- |
| HTTP | Fastify 5 | Fastify 5 | Express 4 | none | Fastify 5 | FastifyAdapter (auth/vehicle/gateway), Express adapter (factor), minimal HTTP (notification) |
| Validation | TypeBox | TypeBox | Zod | n/a | n/a | class-validator DTOs + global ValidationPipe |
| RMQ | raw amqplib | raw amqplib | raw amqplib | raw amqplib | n/a | @golevelup/nestjs-rabbitmq |
| Queue | n/a | bee-queue | bee-queue | bee-queue | n/a | @nestjs/bull (Bull) |
| Cron | setInterval | node-cron | node-cron | node-cron | n/a | @nestjs/schedule |
| Config | hand-rolled | hand-rolled | hand-rolled | hand-rolled | hand-rolled | @nestjs/config + joi |
| Guard | Fastify plugin | Fastify plugin | Express middleware | n/a | JWT plugin | BaseAuthGuard subclass (APP_GUARD) |
| Swagger | @fastify/swagger | @fastify/swagger | none | none | proxied | @nestjs/swagger, jsonDocumentUrl '/json' |
| DB | Prisma 7 | Prisma 7 | Prisma 7 | Prisma 7 | none | unchanged |
| Cache | redis (OTP) | n/a | n/a | n/a | n/a | unchanged |
| Build | tsc | tsc | tsc | tsc | tsc | nest build |

**ESM→CJS flip is a non-trivial mechanic**: all four legacy services are `"type": "module"` with `.js`-suffixed relative imports (TypeScript `nodenext`), while customer/product are CommonJS (`"type"` unset) using `src/...` path aliases. `nest build` targets the customer-style layout (`dist/src/main.js`). The import specifier change (`.js` → alias) is mechanical but touches every file; a codemod (strip `.js` within relative imports, add `paths`/`baseUrl` to tsconfig) covers most of it, remainder manual. Budget roughly half a day per service for the import rewrite + build fixes.
