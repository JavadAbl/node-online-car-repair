export const SERVICE_PERMISSION = 'auth' as const;

export const generateActionPermissionName = (controller: string, action: string) =>
  `${SERVICE_PERMISSION}.${controller}.${action}`;

export const generateControllerPermissionName = (controller: string) =>
  `${SERVICE_PERMISSION}.${controller}`;

/**
 * Derive the full permission list for the global catalog:
 *   actions -> values of the controller permission maps
 *   controllers -> actions with the last segment stripped (deduped)
 *   service -> the service-level root permission
 * Byte-identical to @car-repair/common's derivePermissionList (kept local so
 * the auth service has no import cycle with its own publish path).
 */
export function derivePermissionList(
  service: string,
  actions: string[],
): { name: string; type: 'Service' | 'Controller' | 'Action' }[] {
  const uniqueActions = [...new Set(actions)].sort();
  const controllers = [...new Set(uniqueActions.map((a) => a.split('.').slice(0, -1).join('.')))].sort();

  return [
    { name: service, type: 'Service' as const },
    ...controllers.map((name) => ({ name, type: 'Controller' as const })),
    ...uniqueActions.map((name) => ({ name, type: 'Action' as const })),
  ];
}
