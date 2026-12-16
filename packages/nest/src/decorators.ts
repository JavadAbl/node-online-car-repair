import { SetMetadata } from "@nestjs/common";

export const PUBLIC_KEY = "isPublic";

/**
 * Marks a handler/route as public: the authorization guard skips it entirely.
 * Everything else is guarded by default (secure by default) — the permission
 * is derived automatically from the controller and handler names.
 */
export const Public = () => SetMetadata(PUBLIC_KEY, true);
