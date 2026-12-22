import { UserService } from './user.service';
import { Role } from '../infrastructure/database/generated/prisma/enums';
import {
  RMQ_P_RK_USER_CREATE,
  RMQ_P_RK_USER_UPDATE,
} from '../infrastructure-modules/rmq-module/config/rmq.config';

jest.mock('../auth-module/auth.repositories', () => ({
  UserRepository: class UserRepository {},
  PermissionRepository: class PermissionRepository {},
  RolePermissionRepository: class RolePermissionRepository {},
  UserPermissionRepository: class UserPermissionRepository {},
}));
jest.mock('../infrastructure-modules/prisma-module/prisma.provider', () => ({
  PrismaProvider: class PrismaProvider {},
}));

describe('UserService', () => {
  const mobile = '09121234567';

  const makeService = (existingUser: any = null) => {
    const userRep = {
      findUnique: jest.fn().mockResolvedValue(existingUser),
      findAndCheckExistsBy: jest.fn().mockResolvedValue(existingUser),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      update: jest.fn(),
    };
    const rolePermissionRep = { findMany: jest.fn().mockResolvedValue([]) };
    const userPermissionRep = { findMany: jest.fn().mockResolvedValue([]) };
    const rmqPublisher = { publish: jest.fn().mockResolvedValue(undefined) };
    const service = new UserService(
      userRep as any,
      {} as any,
      rolePermissionRep as any,
      userPermissionRep as any,
      {} as any,
      rmqPublisher as any,
    );
    return { service, userRep, rolePermissionRep, userPermissionRep, rmqPublisher };
  };

  describe('getOrCreateUserForLogin', () => {
    it('creates a first-time user as a customer and publishes the user-create event', async () => {
      const user = { id: 23, mobile, role: Role.Customer, isCustomer: true };
      const { service, userRep, rmqPublisher } = makeService();
      userRep.create.mockResolvedValue(user);

      await expect(service.getOrCreateUserForLogin(mobile)).resolves.toEqual(user);

      expect(userRep.create).toHaveBeenCalledWith({ data: { mobile, role: Role.Customer, isCustomer: true } });
      expect(rmqPublisher.publish).toHaveBeenCalledWith(RMQ_P_RK_USER_CREATE, user);
    });

    it('makes a pre-provisioned staff user a customer on first login and publishes update', async () => {
      const existing = { id: 23, mobile, role: Role.Operator, isCustomer: false };
      const updated = { ...existing, isCustomer: true };
      const { service, userRep, rmqPublisher } = makeService(existing);
      userRep.update.mockResolvedValue(updated);

      await expect(service.getOrCreateUserForLogin(mobile)).resolves.toEqual(updated);

      expect(userRep.update).toHaveBeenCalledWith({ where: { id: 23 }, data: { isCustomer: true } });
      expect(userRep.create).not.toHaveBeenCalled();
      expect(rmqPublisher.publish).toHaveBeenCalledWith(RMQ_P_RK_USER_UPDATE, updated);
    });

    it('leaves an existing customer untouched on subsequent logins', async () => {
      const existing = { id: 23, mobile, role: Role.Customer, isCustomer: true };
      const { service, userRep, rmqPublisher } = makeService(existing);

      await expect(service.getOrCreateUserForLogin(mobile)).resolves.toEqual(existing);

      expect(userRep.update).not.toHaveBeenCalled();
      expect(rmqPublisher.publish).not.toHaveBeenCalled();
    });
  });

  describe('provisionTechnicianUser', () => {
    it('creates a Technician user without customer status and publishes the create event', async () => {
      const user = { id: 23, mobile, role: Role.Technician, isCustomer: false };
      const { service, userRep, rmqPublisher } = makeService();
      userRep.create.mockResolvedValue(user);

      await expect(service.provisionTechnicianUser(mobile)).resolves.toEqual(user);

      expect(userRep.create).toHaveBeenCalledWith({
        data: { mobile, role: Role.Technician, isCustomer: false },
      });
      expect(rmqPublisher.publish).toHaveBeenCalledWith(RMQ_P_RK_USER_CREATE, user);
    });

    it('promotes an existing account to Technician and publishes the update event', async () => {
      const existingUser = { id: 23, mobile, role: Role.Customer, isCustomer: true };
      const updated = { ...existingUser, role: Role.Technician };
      const { service, userRep, rmqPublisher } = makeService(existingUser);
      userRep.update.mockResolvedValue(updated);

      await service.provisionTechnicianUser(mobile);

      expect(userRep.update).toHaveBeenCalledWith({
        where: { id: existingUser.id },
        data: { role: Role.Technician },
      });
      expect(userRep.create).not.toHaveBeenCalled();
      expect(rmqPublisher.publish).toHaveBeenCalledWith(RMQ_P_RK_USER_UPDATE, updated);
    });

    it('is a no-op event-wise when the user is already a Technician', async () => {
      const existingUser = { id: 23, mobile, role: Role.Technician, isCustomer: false };
      const { service, userRep, rmqPublisher } = makeService(existingUser);

      await expect(service.provisionTechnicianUser(mobile)).resolves.toEqual(existingUser);

      expect(userRep.update).not.toHaveBeenCalled();
      expect(rmqPublisher.publish).not.toHaveBeenCalled();
    });
  });

  describe('setUserRole', () => {
    it('changes only the role and publishes the update event', async () => {
      const existing = { id: 23, mobile, role: Role.Customer, isCustomer: true };
      const updated = { ...existing, role: Role.Operator };
      const { service, userRep, rmqPublisher } = makeService(existing);
      userRep.update.mockResolvedValue(updated);

      await service.setUserRole(existing.id, { role: Role.Operator });

      expect(userRep.update).toHaveBeenCalledWith({
        where: { id: existing.id },
        data: { role: Role.Operator },
      });
      expect(rmqPublisher.publish).toHaveBeenCalledWith(RMQ_P_RK_USER_UPDATE, updated);
    });
  });

  describe('getUserClaims', () => {
    it('unions role grants with customer grants when isCustomer is true', async () => {
      const { service, rolePermissionRep, userPermissionRep } = makeService();
      rolePermissionRep.findMany.mockResolvedValue([
        { permissionName: 'factor' },
        { permissionName: 'customer' },
      ]);
      userPermissionRep.findMany.mockResolvedValue([{ permissionName: 'vehicle' }]);

      const claims = await service.getUserClaims({
        id: 23,
        role: Role.Operator,
        isCustomer: true,
      });

      expect(rolePermissionRep.findMany).toHaveBeenCalledWith({
        where: { role: { in: [Role.Operator, Role.Customer] } },
        select: { permissionName: true },
      });
      expect(claims).toEqual(['factor', 'customer', 'vehicle']);
    });

    it('omits customer grants for a non-customer user', async () => {
      const { service, rolePermissionRep } = makeService();
      rolePermissionRep.findMany.mockResolvedValue([{ permissionName: 'factor' }]);

      const claims = await service.getUserClaims({
        id: 23,
        role: Role.Technician,
        isCustomer: false,
      });

      expect(rolePermissionRep.findMany).toHaveBeenCalledWith({
        where: { role: { in: [Role.Technician] } },
        select: { permissionName: true },
      });
      expect(claims).toEqual(['factor']);
    });
  });
});
