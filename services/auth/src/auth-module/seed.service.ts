// seed.service.ts
// Idempotent bootstrap admin, driven by SEED_ADMIN_MOBILE (see .env.example).
//
// Chicken-and-egg problem this solves: granting roles requires an Admin
// (every route is permission-guarded), but the first real user only ever
// gets created through OTP login — with the default role Customer and no
// grants. So the very first login can never bootstrap an Admin organically.
//
// Semantics (run once at boot, safe to repeat on every restart):
//   - SEED_ADMIN_MOBILE unset/empty  -> seed disabled, nothing happens
//   - user does not exist            -> create it with role=Admin,
//                                       isCustomer=false AND publish
//                                       auth.api-user.create (customer-service
//                                       only creates a Customers row for
//                                       isCustomer users, so the admin gets a
//                                       profile only after their first login)
//   - user exists with another role  -> promote to Admin (self-heals the
//                                       "already logged in as Customer" case)
//                                       and publish auth.api-user.update
//   - user exists as Admin           -> no-op
//
// customer-service treats user updates idempotently: an update only creates a
// missing Customers row, so re-publishing on promotion is safe. Boot-time
// re-promotion is intentional (removing the env var stops it — see .env.example)
// and matches the claims-staleness model: a demotion/promotion reaches the
// user's token at their next refresh.

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Role } from 'src/infrastructure/database/generated/prisma/enums';
import { UserRepository } from './auth.repositories';
import { RabbitMQPublisher } from '../infrastructure-modules/rmq-module/rmq-publisher.service';
import { RMQ_P_RK_USER_CREATE, RMQ_P_RK_USER_UPDATE } from '../infrastructure-modules/rmq-module/config/rmq.config';
import { AppConfig, ConfigType } from '../common/config/config.type';

@Injectable()
export class SeedService {
  constructor(
    private readonly configService: ConfigService<ConfigType>,
    private readonly userRep: UserRepository,
    private readonly rmqPublisher: RabbitMQPublisher,
  ) {}

  async seedAdminUser(): Promise<void> {
    const mobile = this.configService.get<AppConfig>('app')!.SEED_ADMIN_MOBILE;
    if (!mobile) {
      console.log('[seed] SEED_ADMIN_MOBILE is not set — skipping admin seed');
      return;
    }

    const existing = await this.userRep.findUnique({ where: { mobile } });

    if (!existing) {
      const user = await this.userRep.create({
        data: { mobile, role: Role.Admin, isCustomer: false },
      });
      // Mirror getOrCreateUserForLogin's fan-out so a seeded admin is
      // indistinguishable from one created by a first login.
      await this.rmqPublisher.publish(RMQ_P_RK_USER_CREATE, user);
      console.log(`[seed] created admin user (id=${user.id}, mobile=${mobile})`);
      return;
    }

    if (existing.role !== Role.Admin) {
      const updated = await this.userRep.update({
        where: { id: existing.id },
        data: { role: Role.Admin },
      });
      await this.rmqPublisher.publish(RMQ_P_RK_USER_UPDATE, updated);
      console.log(`[seed] promoted existing user id=${existing.id} (mobile=${mobile}) to Admin`);
      return;
    }

    console.log(`[seed] admin user already present (id=${existing.id}) — nothing to do`);
  }
}
