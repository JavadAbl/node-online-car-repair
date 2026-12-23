// Gateway-injected identity (legacy user-context.plugin.ts):
//   user.id       <- Number(x-user-id)
//   user.mobile   <- x-user-mobile (forwarded only to vehicle-api)
//   user.role     <- x-user-role
//   user.permissions <- parseClaims(x-user-permissions)
// In Nest, controllers read this off the request via a small interceptor
// that decorates req.user the same way the plugin decorated request.user.
export type UserContext = {
  id: number;
  mobile: string;
  role: string;
  permissions: string[];
};
