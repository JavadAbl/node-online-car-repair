
میکروسرویس فول‌استک ارائه خدمات آنلاین تعمیر و نگهداری خودرو.

#### بک‌اند

* طراحی و پیاده‌سازی **معماری میکروسرویس** با استفاده از **NestJS**، **Express.js** و **Fastify**.
* پیاده‌سازی ارتباط غیرهمزمان بین سرویس‌ها با استفاده از **RabbitMQ** و **Redis**.
* توسعه فرآیندهای مبتنی بر رویداد (Event-Driven) و پردازش وظایف پس‌زمینه با استفاده از **Queue Jobs** و **Cron Jobs**.
* استفاده از **Prisma ORM** به‌عنوان لایه دسترسی به داده و انتزاع پایگاه داده.
* توسعه سرویس‌های مقیاس‌پذیر و قابل نگهداری بر اساس اصل تفکیک مسئولیت‌ها (Separation of Concerns).

#### فرانت‌اند

* توسعه رابط کاربری مدرن با استفاده از **Next.js**.
* طراحی کامپوننت‌های قابل استفاده مجدد و واکنش‌گرا با **Shadcn/UI**.
* پیاده‌سازی مدیریت و اعتبارسنجی فرم‌ها با **React Hook Form**.
* مدیریت ارتباط با API، کشینگ و وضعیت داده‌ها با استفاده از **RTK Query**.

#### فناوری‌ها

NestJS، Express.js، Fastify، Next.js، React، TypeScript، RabbitMQ، Redis، Prisma ORM، MySQL، RTK Query، React Hook Form، Shadcn/UI

---

## Online Car Repair Application


Full-stack platform for providing online automobile repair and maintenance services.

#### Backend

* Designed and implemented a **Microservices Architecture** using **NestJS**, **Express.js**, and **Fastify**.
* Established asynchronous communication between services using **RabbitMQ** and **Redis**.
* Implemented event-driven workflows and background task processing with **Queue Jobs** and **Cron Jobs**.
* Utilized **Prisma ORM** as the data access layer and database abstraction.
* Built scalable and maintainable services following separation of concerns principles.

#### Frontend

* Developed a modern web application using **Next.js**.
* Built responsive and reusable UI components with **Shadcn/UI**.
* Implemented form management and validation using **React Hook Form**.
* Managed API communication, caching, and remote state using **RTK Query**.

#### Technologies

NestJS, Express.js, Fastify, Next.js, React, TypeScript, RabbitMQ, Redis, Prisma ORM, MySQL, RTK Query, React Hook Form, Shadcn/UI

---

## Repository layout (npm workspaces + Turborepo)

```
client/        Next.js app                      @car-repair/client
services/      gateway + 6 microservices        @car-repair/{auth,customer,product,factor,vehicle,notification,gateway}
packages/      shared workspace packages        @car-repair/{common,config,data,nest}
scripts/       dev/ env helper scripts
```

One root `package-lock.json`, one `npm ci` at the root, and `turbo` orchestrates
per-workspace scripts (`build`, `typecheck`, `test`, `prisma:generate`, `dev`).

```bash
npm ci
npm run build            # builds packages/* first, then every service + client
npm run prisma:generate  # regenerate service-local Prisma clients
npm run typecheck
npm test
```

## Three ways to run the stack

| Workflow | Compose file | App code runs | Dependencies (MySQL, Redis, RabbitMQ) run |
| --- | --- | --- | --- |
| Local dev | `compose.local.yaml` | natively on your machine (`npm run dev:local`) | in Docker |
| Docker dev | `compose.dev.yaml` | in Docker (`Dockerfile.dev`, hot reload) | in Docker |
| Docker prod | `compose.prod.yaml` | in Docker (`Dockerfile.prod`, compiled) | in Docker |

### 1. Local dev — apps on the host, dependencies in Docker

```bash
npm ci
npm run env:local          # copies .env.local.example -> .env / services/*/.env / client/.env
npm run infra:up           # docker compose -f compose.local.yaml up -d (MySQL :3306, Redis :6379, RabbitMQ :5672/:15672)
npm run prisma:generate
npm run dev:local          # all services natively + client on :3001 (gateway stays on :3000)
```

* The native processes read the gitignored `services/*/.env` and `client/.env`
  created from the `.env.local.example` templates (hosts `127.0.0.1` / `localhost`).
* `npm run dev` (plain turbo) also works: the client is pinned to :3001 in
  `client/package.json` (`dev` script), so it cannot collide with the
  gateway on :3000. The Docker dev flow overrides this with the
  `dev:docker` script (:3000 inside the container, where nginx routes
  `client:3000`).
* `client/.env` points `NEXT_PUBLIC_API_BASE_URL` at `http://localhost:3000/`
  (gateway), so the browser talks to the gateway cross-origin (CORS is open).
* Run Prisma schema sync per service with `npm run prisma:push -w @car-repair/<svc>`
  after the infra is up.

### 2. Docker dev — apps + dependencies in Docker (hot reload)

```bash
npm run env:dev          # copies .env.docker.example -> .env / services/*/.env.docker / client/.env.docker
docker compose -f compose.dev.yaml up --build
```

* Each service builds from `services/<svc>/Dockerfile.dev` (root context), installs
  workspace deps with `npm ci`, builds the shared `packages/*`, and runs
  `npm run dev` with `src/` bind-mounted for hot reload.
* Reads the gitignored `services/*/.env.docker` and `client/.env.docker` files
  created from the `.env.docker.example` templates (container service names,
  `0.0.0.0` binds). No host `node_modules` is mounted.
* Nginx is the single public entry point on port **80**: it routes the microservice
  API prefixes to the gateway and everything else to the Next.js client.

| URL | What |
| --- | --- |
| http://localhost | Next.js client |
| http://localhost/auth-api/... (also customer/factor/vehicle/product/notification/service-api) | Gateway -> microservices |
| http://localhost/api-docs/auth-api/swagger.json | Swagger specs (raw JSON) |
| http://localhost:15672 | RabbitMQ management (app_user / app_password) |
| http://localhost:8082 | phpMyAdmin |
| http://localhost:8083 | Dozzle (container logs) |

* The browser-facing API address is injected as `NEXT_PUBLIC_API_BASE_URL=/`
  (same-origin relative) from `client/.env.docker`.
* After editing a service's `package.json`, run
  `docker compose -f compose.dev.yaml up -d --build <service>` so the image
  picks up the new dependency graph.
* The dev stack intentionally serves plain **HTTP**.

### 3. Docker prod — apps + dependencies in Docker (compiled)

```bash
npm run env:prod           # copies .env.prod.example -> .env / services/*/.env.prod (edit secrets!)
docker compose -f compose.prod.yaml up -d --build
```

Every service builds from `services/<svc>/Dockerfile.prod`: a multi-stage image
that installs workspace dependencies, generates the Prisma client, compiles the
target and its workspace packages via Turbo, prunes dev dependencies, and runs
the compiled output as the non-root `node` user — no bind mounts, no dev servers,
no dev utilities (phpMyAdmin/Dozzle are dev-only).

Production notes:

* Per-service secrets live in the gitignored `services/*/.env.prod` files created
  from the `.env.prod.example` templates; infra credentials come from the root
  `.env` (`MYSQL_ROOT_PASSWORD`, `REDIS_PASSWORD`, `RABBITMQ_USER`, `RABBITMQ_PASS`).
* The prod project is named `node-microservice-ecommerce-prod`, so it can coexist
  with the dev stacks on the same host (separate volumes/networks).
* The client is built with a RELATIVE API base (`NEXT_PUBLIC_API_BASE_URL=/`):
  nginx is the single origin and TLS terminates at the edge in front of it, so
  the same client image works on any domain — changing the domain later requires
  NO rebuild. (Pass the build arg only for split-origin deployments.)
* Services sync their schema at boot with `prisma db push --accept-data-loss`
  (the repo has no committed migrations yet). For real production data, adopt
  `prisma migrate` and switch the boot command to `prisma migrate deploy`.
* Before deploying the removal of the `NewUser` role, run
  `scripts/migrate-newuser-role.sql` against the MySQL server once. It converts
  existing accounts to `Customer` and reconciles old role grants before Prisma
  syncs the reduced role enums.
* HTTPS: TLS terminates at the edge (cloud load balancer / host nginx / Caddy)
  which forwards to the stack's nginx over plain HTTP; the containers themselves
  stay HTTP-only behind it.
