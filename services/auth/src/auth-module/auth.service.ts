import { Injectable } from '@nestjs/common';
import { randomInt, randomUUID } from 'crypto';
import { BadRequestError, TooManyRequestsError, UnauthorizedError } from '@car-repair/common';
import { buildFindManyArgs } from '@car-repair/data';
import { OtpStore } from '../infrastructure-modules/cache-module/otp.store';
import { RedisService } from '../infrastructure-modules/cache-module/redis.service';
import { evaluateSend, evaluateVerify, OTP_POLICY } from './otp-policy';
import { OtpMock } from './otp-mock';
import { isMobileNumber } from '../common/utils/app.util';
import { isDev } from '../common/config/app.config';
import { TokenService, REFRESH_TOKEN_TTL_MS, REFRESH_REUSE_GRACE_MS } from './token.service';
import { UserService } from '../user-module/user.service';
import { RabbitMQPublisher } from '../infrastructure-modules/rmq-module/rmq-publisher.service';
import {
  RMQ_P_RK_PERMISSIONS,
  RMQ_P_RK_ROLE_PERMISSION_CREATE,
  RMQ_P_RK_ROLE_PERMISSION_DELETE,
} from '../infrastructure-modules/rmq-module/config/rmq.config';
import {
  CreateRolePermissionDto,
  PermissionSyncEvent,
  RefreshDto,
  LogoutDto,
  SyncRolePermissionsDto,
  SendOtpDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import {
  PermissionRepository,
  RefreshTokenRepository,
  RolePermissionRepository,
  UserRepository,
  UserPermissionRepository,
} from './auth.repositories';
import { PrismaProvider } from '../infrastructure-modules/prisma-module/prisma.provider';
import { Role } from 'src/infrastructure/database/generated/prisma/enums';

/** Audit context captured whenever a session is issued or rotated. */
export interface SessionContext {
  ip?: string;
  userAgent?: string;
}

export type UserRef = { id: number; mobile?: string; role: Role; isCustomer?: boolean };

// ---------------------------------------------------------------------------
// Helper: generate a random OTP (mock short-circuits to the fixed value)
// ---------------------------------------------------------------------------

@Injectable()
export class AuthService {
  constructor(
    private readonly otpStore: OtpStore,
    private readonly redis: RedisService,
    private readonly otpMock: OtpMock,
    private readonly tokenService: TokenService,
    private readonly userService: UserService,
    private readonly rmqPublisher: RabbitMQPublisher,
    private readonly refreshTokenRep: RefreshTokenRepository,
    private readonly permissionRep: PermissionRepository,
    private readonly rolePermissionRep: RolePermissionRepository,
    private readonly userRep: UserRepository,
    private readonly prismaProvider: PrismaProvider,
    private readonly userPermissionRep: UserPermissionRepository,
  ) {}

  // -------------------------------------------------------------------------
  // OTP flow (throttled)
  // -------------------------------------------------------------------------

  async sendOtp(payload: SendOtpDto): Promise<void> {
    const { mobile } = payload;
    if (!isMobileNumber(mobile)) throw new BadRequestError('Invalid mobile');

    await this.redis.checkConnection();

    // Gate 1+2: per-mobile cooldown and per-window volume cap (pure policy).
    const decision = evaluateSend({
      cooldownActive: await this.otpStore.hasCooldown(mobile),
      sendsInWindow: await this.otpStore.getSendCount(mobile),
    });
    if (!decision.allow) {
      throw new TooManyRequestsError(
        decision.reason === 'cooldown'
          ? `Please wait ${OTP_POLICY.RESEND_COOLDOWN_SECONDS}s before requesting another code`
          : 'Too many otp requests for this mobile; try again later',
      );
    }

    // The counter is only incremented once the request is allowed through.
    await this.otpStore.incrSendCount(mobile);

    // Dev mock (OTP_FIXED_CODE): predictable value, REAL pipeline — the code
    // is stored in Redis and must still be verified within its TTL, under the
    // same cooldown / volume cap / attempt limits as production.
    const otp = this.otpMock.code ?? randomInt(100000, 999999).toString();
    await this.otpStore.setCode(mobile, otp);
    await this.otpStore.startCooldown(mobile);
    // A fresh code gets a fresh attempt budget.
    await this.otpStore.resetFailedAttempts(mobile);

    // Dev convenience (no SMS integration yet): the code is visible server-side.
    // In every other environment the code leaves the process only inside the OTP key.
    if (isDev()) console.log(`[dev] OTP for ${mobile}: ${otp}`);
    //todo: real SMS provider integration (prod)
  }

  async verifyOtp(payload: VerifyOtpDto, ctx: SessionContext = {}) {
    const { mobile, otp } = payload;
    if (!isMobileNumber(mobile)) throw new BadRequestError('Invalid mobile');

    await this.redis.checkConnection();

    const cachedOtp = await this.otpStore.getCode(mobile);
    const outcome = evaluateVerify({
      cachedOtp,
      submitted: otp,
      failedAttempts: await this.otpStore.getFailedAttempts(mobile),
    });

    if (outcome.kind === 'no_code') throw new BadRequestError('Otp code was expired');

    if (outcome.kind === 'wrong' || outcome.kind === 'wrong_final') {
      await this.otpStore.incrFailedAttempts(mobile);
      if (outcome.kind === 'wrong_final') {
        // Budget exhausted: void the code, force a fresh SendOtp.
        await this.otpStore.deleteCode(mobile);
        throw new UnauthorizedError('Wrong otp code; request a new code');
      }
      throw new UnauthorizedError(`Wrong otp code (${outcome.attemptsLeft} attempt(s) left)`);
    }

    // Match: burn the code (no replay within its TTL) and clear attempt history.
    await this.otpStore.deleteCode(mobile);
    await this.otpStore.resetFailedAttempts(mobile);

    const user = await this.userService.getOrCreateUserForLogin(mobile);
    return this.issueSession(user, ctx);
  }

  // -------------------------------------------------------------------------
  // Session issuance (login) and rotation (refresh)
  // -------------------------------------------------------------------------

  /**
   * Issues a brand-new session for a user: persists the RefreshToken row FIRST
   * (fail-closed — no row, no tokens), then signs the pair embedding its jti.
   * Claims = role grants + user grants at issuance time.
   */
  private async issueSession(user: UserRef, ctx: SessionContext) {
    const permissions = await this.userService.getUserClaims(user);
    const jti = randomUUID();

    // Row is the source of truth for the token's lifetime; create before signing.
    await this.refreshTokenRep.create({
      data: {
        jti,
        userId: user.id,
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      },
    });

    return this.tokenService.generateTokens(
      { userId: user.id, mobile: user.mobile, role: user.role, isCustomer: user.isCustomer, permissions },
      { refreshJti: jti },
    );
  }

  /**
   * Refresh with rotation. The presented token is ALWAYS retired and replaced:
   *
   *   1. verify JWT (refresh secret, typ=refresh, jti present) — 401 otherwise
   *   2. atomically claim the DB row (only if still live): mark revoked + link to successor
   *   3. create the successor row, then sign the new pair
   *
   * Claim failure means one of:
   *   - row already revoked  -> REPLAY of a rotated token. Assume theft and revoke
   *                             every live session of that user (reuse detection).
   *   - row unknown          -> forged or pre-rotation legacy token -> plain 401.
   *
   * Claims are ALWAYS re-derived from the database (never copied from the old
   * token), so role/grant changes apply at most one refresh later.
   */
  async refresh(payload: RefreshDto, ctx: SessionContext = {}) {
    const decoded = this.tokenService.verifyRefreshToken(payload.refreshToken);
    const oldJti = decoded.jti!;

    const user = await this.userRep.findUnique({ where: { id: decoded.userId } });
    if (!user) throw new UnauthorizedError('User no longer exists');

    const permissions = await this.userService.getUserClaims(user);
    const now = new Date();
    const successorJti = randomUUID();

    const claimed = await this.prismaProvider.$transaction(async (tx) => {
      // Atomic claim: succeeds only while the row is live. Concurrent refreshes
      // with the same token — exactly one wins, the loser detects the replay.
      const res = await tx.refreshToken.updateMany({
        where: { jti: oldJti, revokedAt: null },
        data: { revokedAt: now, replacedByJti: successorJti },
      });
      if (res.count === 0) return false;

      await tx.refreshToken.create({
        data: {
          jti: successorJti,
          userId: user.id,
          expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS),
          ip: ctx.ip,
          userAgent: ctx.userAgent,
        },
      });
      return true;
    });

    if (!claimed) {
      const record = await this.refreshTokenRep.findUnique({ where: { jti: oldJti } });
      if (record && record.revokedAt) {
        const revokedMsAgo = now.getTime() - record.revokedAt.getTime();
        // replacedByJti is set ONLY by a normal rotation — a sibling tab lost
        // the claim race to another refresh. A row revoked WITHOUT a successor
        // was killed by reuse detection or logout; those must never be
        // refreshed again, grace or not (else a thief could resurrect a nuked
        // session by replaying within the window).
        const revokedByRotation = record.replacedByJti !== null;
        if (revokedByRotation && revokedMsAgo <= REFRESH_REUSE_GRACE_MS) {
          // Concurrent use of the SAME token by sibling tabs: every tab of a
          // user restores the same pair from localStorage, and when the access
          // token expires they can all hit 401 at once — only one wins the
          // atomic claim. The losers are NOT attackers; without a grace window
          // the reuse detection below revoked EVERY session of the user, and
          // every subsequent direct page load bounced to /login (observed as
          // "sidebar missing on direct /admin load" while warm SPA tabs kept
          // working). Within the grace window a losing tab gets its own
          // successor instead. Trade-off: a thief replaying within the window
          // also succeeds — accepted, and standard practice (cf. Auth0/Cognito
          // reuse-detection grace). Beyond the window it is treated as theft.
          const graceJti = randomUUID();
          await this.refreshTokenRep.create({
            data: {
              jti: graceJti,
              userId: user.id,
              expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS),
              ip: ctx.ip,
              userAgent: ctx.userAgent,
            },
          });
          return this.tokenService.generateTokens(
            { userId: user.id, mobile: user.mobile, role: user.role, isCustomer: user.isCustomer, permissions },
            { refreshJti: graceJti },
          );
        }
        // Replay of an already-rotated token (beyond grace): assume compromise, kill all sessions.
        await this.refreshTokenRep.updateMany({
          where: { userId: record.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        throw new UnauthorizedError('Refresh token reuse detected; all sessions were revoked');
      }
      throw new UnauthorizedError('Invalid or Expired Refresh Token');
    }

    return this.tokenService.generateTokens(
      { userId: user.id, mobile: user.mobile, role: user.role, isCustomer: user.isCustomer, permissions },
      { refreshJti: successorJti },
    );
  }

  /**
   * Revokes the caller's own refresh token. Idempotent: unknown, foreign or
   * already-revoked tokens are silently accepted (logout must never fail UX-wise).
   */
  async logout(payload: LogoutDto, ctx: { userId: number }): Promise<void> {
    const decoded = this.tokenService.verifyRefreshToken(payload.refreshToken);
    const record = await this.refreshTokenRep.findUnique({ where: { jti: decoded.jti! } });
    if (!record || record.userId !== ctx.userId) return; // not ours -> nothing to do

    await this.refreshTokenRep.updateMany({
      where: { jti: record.jti, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Periodic sweep of rows whose tokens can no longer be replayed anyway. */
  async pruneExpiredRefreshTokens(): Promise<number> {
    const res = await this.refreshTokenRep.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    return res.count;
  }

  // -------------------------------------------------------------------------
  // Permission catalog (auth is the OWNER of the global catalog)
  // -------------------------------------------------------------------------

  /**
   * Receives a service's permission list and syncs it into the global catalog
   * (PermissionReference). Only that service's own prefix is touched.
   */
  async syncPermission(payload: PermissionSyncEvent): Promise<void> {
    const serviceEntry = payload.find((p) => p.type === 'Service');
    if (!serviceEntry) throw new Error('Permission sync payload is missing its Service entry');

    // The whole sync is idempotent, so a P2034 (deadlock / write conflict,
    // e.g. racing an admin catalog edit) is safe to retry after a backoff.
    const maxAttempts = 3;
    for (let attempt = 1; ; attempt++) {
      try {
        await this.applyPermissionSync(payload, serviceEntry.name);
        return;
      } catch (err) {
        const isWriteConflict = (err as { code?: string }).code === 'P2034';
        if (!isWriteConflict || attempt >= maxAttempts) throw err;
        await new Promise((resolve) => setTimeout(resolve, 200 * attempt));
      }
    }
  }

  private async applyPermissionSync(payload: PermissionSyncEvent, serviceName: string) {
    await this.prismaProvider.$transaction(async (tx) => {
      const incomingNames = payload.map((p) => p.name);

      // Delete catalog rows of THIS service that are no longer declared.
      // (The startsWith prefix guard makes sure other services' rows are never touched.)
      await tx.permissionReference.deleteMany({
        where: { name: { notIn: incomingNames, startsWith: serviceName } },
      });

      // Upsert the declared permissions (insert new, update type if it changed).
      for (const permission of payload) {
        await tx.permissionReference.upsert({
          where: { name: permission.name },
          update: { type: permission.type },
          create: { name: permission.name, type: permission.type },
        });
      }
    });
  }

  /**
   * Publishes this service's own route permissions into the global catalog
   * through the standard permission-sync flow (consumed by this same service).
   */
  async publishOwnPermissions(list: PermissionSyncEvent): Promise<void> {
    await this.rmqPublisher.publish(RMQ_P_RK_PERMISSIONS, list);
  }

  getRolePermissions(query: any) {
    const criteria = buildFindManyArgs(query) as Parameters<typeof this.rolePermissionRep.findMany>[0];
    return this.rolePermissionRep.findMany(criteria);
  }

  async createRolePermission(payload: CreateRolePermissionDto): Promise<void> {
    const { permissionName, role } = payload;
    await this.rolePermissionRep.checkDuplicateBy(
      { where: { permissionName, role } },
      'permissionName',
      permissionName,
    );

    await this.permissionRep.findAndCheckExistsBy(
      { where: { name: permissionName } },
      'name',
      permissionName,
    );
    const createdRolePermission = await this.rolePermissionRep.create({ data: { permissionName, role } });
    await this.rmqPublisher.publish(RMQ_P_RK_ROLE_PERMISSION_CREATE, createdRolePermission);
  }

  async deleteRolePermission(id: number): Promise<void> {
    await this.rolePermissionRep.findAndCheckExistsBy({ where: { id } }, 'id', id);
    await this.rolePermissionRep.remove({ where: { id } });
    await this.rmqPublisher.publish(RMQ_P_RK_ROLE_PERMISSION_DELETE, { id });
  }

  /** The full global catalog — every permission every service has declared. */
  getPermissionReferences() {
    return this.permissionRep.findMany({ orderBy: { name: 'asc' } });
  }

  /** The available roles (kept in sync with the database enum by definition). */
  getRoles(): string[] {
    return Object.values(Role);
  }

  /** Every grant of one role — the seed state for the admin permissions screen. */
  getRolePermissionsByRole(role: Role) {
    return this.rolePermissionRep.findMany({ where: { role }, orderBy: { permissionName: 'asc' } });
  }

  /**
   * Replaces a role's grants with the submitted list in one atomic save:
   *
   *   1. every submitted name must exist in the permission catalog (fail-closed)
   *   2. diff against the current rows -> only real changes hit the database
   *   3. persist add+remove inside ONE transaction
   *   4. after commit, fan out the same create/delete events the single-grant
   *      endpoints emit, so every service's local mirror stays consistent
   *
   * Grants take effect for a user at their next token refresh (claims are
   * re-derived from the database there) or immediately via the mirror fallback.
   */
  async syncRolePermissions(payload: SyncRolePermissionsDto) {
    const { role, permissionNames } = payload;
    const desired = [...new Set(permissionNames)];

    // Fail-closed on unknown names: a typo must never silently grant nothing.
    if (desired.length > 0) {
      const known = await this.permissionRep.findMany({ where: { name: { in: desired } } });
      if (known.length !== desired.length) {
        const knownNames = new Set(known.map((k: any) => k.name));
        const unknown = desired.filter((name) => !knownNames.has(name));
        throw new BadRequestError(`Unknown permission(s): ${unknown.join(', ')}`);
      }
    }

    const current = await this.rolePermissionRep.findMany({ where: { role } });
    const currentNames = new Set(current.map((row: any) => row.permissionName));
    const toAdd = desired.filter((name) => !currentNames.has(name));
    const toRemove = (current as any[]).filter((row) => !desired.includes(row.permissionName));

    if (toAdd.length > 0 || toRemove.length > 0) {
      await this.prismaProvider.$transaction(async (tx) => {
        if (toAdd.length > 0) {
          await tx.rolePermission.createMany({
            data: toAdd.map((permissionName) => ({ role, permissionName })),
          });
        }
        if (toRemove.length > 0) {
          await tx.rolePermission.deleteMany({
            where: { id: { in: toRemove.map((row) => row.id) } },
          });
        }
      });

      // Publish after commit (never announce rolled-back changes).
      // Added rows are re-read so the events carry the generated ids the
      // downstream mirrors copy into their local RolePermission tables.
      if (toAdd.length > 0) {
        const added = await this.rolePermissionRep.findMany({
          where: { role, permissionName: { in: toAdd } },
        });
        for (const row of added as any[]) {
          await this.rmqPublisher.publish(RMQ_P_RK_ROLE_PERMISSION_CREATE, row);
        }
      }
      for (const row of toRemove) {
        await this.rmqPublisher.publish(RMQ_P_RK_ROLE_PERMISSION_DELETE, { id: row.id });
      }
    }

    return this.rolePermissionRep.findMany({ where: { role }, orderBy: { permissionName: 'asc' } });
  }
}
