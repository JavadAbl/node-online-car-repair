// gateway.utils.ts — identity header handling, preserved 1:1 from the
// legacy routes.ts helpers.
import type { IncomingHttpHeaders } from 'node:http';

/**
 * Removes any client-supplied identity headers so they can never be forged.
 * The gateway is the only party allowed to set x-user-* (from the verified JWT).
 */
export function stripUserHeaders(
  headers: IncomingHttpHeaders,
): Record<string, string | string[] | undefined> {
  const safe: Record<string, any> = { ...headers };
  delete safe['x-user-id'];
  delete safe['x-user-mobile'];
  delete safe['x-user-role'];
  delete safe['x-user-permissions'];
  return safe;
}

function singleHeader(jwtPayload: any, key: 'userId' | 'role', fallback: string): string {
  const value = jwtPayload?.[key];
  return value === undefined || value === null ? fallback : String(value);
}

/** Identity headers derived from the verified JWT, ready for the downstream guard. */
export function identityHeaders(jwtPayload: any, includeMobile = false): Record<string, string> {
  const permissions = Array.isArray(jwtPayload?.permissions)
    ? jwtPayload.permissions.filter((p: unknown): p is string => typeof p === 'string')
    : [];

  const headers: Record<string, string> = {
    'x-user-id': singleHeader(jwtPayload, 'userId', ''),
    'x-user-role': singleHeader(jwtPayload, 'role', ''),
    // JSON array: downstream guards parse this with parseClaims().
    'x-user-permissions': JSON.stringify(permissions),
  };
  if (includeMobile && typeof jwtPayload?.mobile === 'string') {
    headers['x-user-mobile'] = jwtPayload.mobile;
  }
  return headers;
}
