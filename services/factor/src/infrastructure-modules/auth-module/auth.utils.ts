// Permission name derivation for the factor service — single source of truth.
// The full registry (service + controller + action levels) is derived from the
// controller/handler names at startup and published to the auth service's
// global catalog via auth.api-permission.sync.
export const SERVICE_PERMISSION = 'factor' as const;

export const generateActionPermissionName = (controller: string, action: string) =>
  `${SERVICE_PERMISSION}.${controller}.${action}`;

export const generateControllerPermissionName = (controller: string) =>
  `${SERVICE_PERMISSION}.${controller}`;

/**
 * Derive the full permission list for the global catalog:
 *   actions -> derived action permissions
 *   controllers -> actions with the last segment stripped (deduped)
 *   service -> the service-level root permission
 * Byte-identical to the legacy derivePermissionList output.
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
