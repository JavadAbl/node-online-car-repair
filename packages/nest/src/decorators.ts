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
 * Marks a handler as authenticated-only: any valid identity passes, no
 * permission is derived or required (legacy useAuth() with no argument /
 * auth: { authenticatedOnly: true }). Anonymous requests still fail with
 * 401 in the guard.
 */
export const AuthenticatedOnly = () => SetMetadata(AUTHENTICATED_ONLY_KEY, true);
