-- Run once before deploying schemas that remove the NewUser enum value.
-- Existing accounts become customers, while old NewUser role grants are
-- merged into Customer without duplicating an existing Customer grant.

START TRANSACTION;

UPDATE auth_db.User
SET role = 'Customer', updatedAt = CURRENT_TIMESTAMP(3)
WHERE role = 'NewUser';

DELETE old_grant
FROM auth_db.RolePermission AS old_grant
JOIN auth_db.RolePermission AS customer_grant
  ON customer_grant.role = 'Customer'
 AND customer_grant.permissionName = old_grant.permissionName
WHERE old_grant.role = 'NewUser';

UPDATE auth_db.RolePermission
SET role = 'Customer', updatedAt = CURRENT_TIMESTAMP(3)
WHERE role = 'NewUser';

DELETE old_grant
FROM customer_db.RolePermission AS old_grant
JOIN customer_db.RolePermission AS customer_grant
  ON customer_grant.role = 'Customer'
 AND customer_grant.permissionName = old_grant.permissionName
WHERE old_grant.role = 'NewUser';

UPDATE customer_db.RolePermission
SET role = 'Customer', updatedAt = CURRENT_TIMESTAMP(3)
WHERE role = 'NewUser';

DELETE old_grant
FROM product_db.RolePermission AS old_grant
JOIN product_db.RolePermission AS customer_grant
  ON customer_grant.role = 'Customer'
 AND customer_grant.permissionName = old_grant.permissionName
WHERE old_grant.role = 'NewUser';

UPDATE product_db.RolePermission
SET role = 'Customer', updatedAt = CURRENT_TIMESTAMP(3)
WHERE role = 'NewUser';

DELETE old_grant
FROM vehicle_db.RolePermission AS old_grant
JOIN vehicle_db.RolePermission AS customer_grant
  ON customer_grant.role = 'Customer'
 AND customer_grant.permissionName = old_grant.permissionName
WHERE old_grant.role = 'NewUser';

UPDATE vehicle_db.RolePermission
SET role = 'Customer', updatedAt = CURRENT_TIMESTAMP(3)
WHERE role = 'NewUser';

COMMIT;
