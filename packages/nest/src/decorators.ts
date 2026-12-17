import { SetMetadata } from "@nestjs/common";

export const PUBLIC_KEY = "isPublic";

/**
 * Marks a handler/route as public: the authorization guard skips it entirely.
 * Everything else is guarded by default (secure by default) — the permission
 * is derived automatically from the controller and handler names.
 */
export const Public = () => SetMetadata(PUBLIC_KEY, true);

export const AUTHENTICATED_ONLY_KEY = "authenticatedOnly";

/**
 * Marks a handler/route as "identity without permission": the guard verifies
 * the caller is authenticated (gateway-injected x-user-id) but performs NO
 * permission check. This is the NestJS counterpart of the legacy Fastify
 * plugins' `auth: { authenticatedOnly: true }` route option, used by routes
 * like Logout or "get my own context" where any valid identity is enough.
 *
 * Not to be confused with @Public(): an authenticated-only route still
 * rejects anonymous requests with 401.
 */
export const AuthenticatedOnly = () => SetMetadata(AUTHENTICATED_ONLY_KEY, true);
