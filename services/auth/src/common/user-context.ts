// Gateway-injected identity (legacy user-context.plugin.ts):
//   user.id       <- Number(x-user-id)
//   user.role     <- x-user-role
//   user.permissions <- parseClaims(x-user-permissions)
// In Nest, controllers read this off the request via a small interceptor
// that decorates req.user the same way the plugin decorated request.user.
export type UserContext = {
  id: number;
  role: string;
  permissions: string[];
};
