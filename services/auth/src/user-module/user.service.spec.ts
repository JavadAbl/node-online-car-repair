import { UserService } from './user.service';
import { Role } from '../infrastructure/database/generated/prisma/enums';
import { RMQ_P_RK_USER_CREATE } from '../infrastructure-modules/rmq-module/config/rmq.config';

jest.mock('../auth-module/auth.repositories', () => ({
  UserRepository: class UserRepository {},
  PermissionRepository: class PermissionRepository {},
  RolePermissionRepository: class RolePermissionRepository {},
  UserPermissionRepository: class UserPermissionRepository {},
}));
jest.mock('../infrastructure-modules/prisma-module/prisma.provider', () => ({
  PrismaProvider: class PrismaProvider {},
}));

describe('UserService.provisionTechnicianUser', () => {
  const mobile = '09121234567';

  const makeService = (existingUser: any = null) => {
    const userRep = {
      findUnique: jest.fn().mockResolvedValue(existingUser),
      create: jest.fn(),
      update: jest.fn(),
    };
    const rmqPublisher = { publish: jest.fn().mockResolvedValue(undefined) };
    const service = new UserService(
      userRep as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      rmqPublisher as any,
    );
    return { service, userRep, rmqPublisher };
  };

  it('creates a Technician user and publishes the existing user-create event', async () => {
    const user = { id: 23, mobile, role: Role.Technician };
    const { service, userRep, rmqPublisher } = makeService();
    userRep.create.mockResolvedValue(user);

    await expect(service.provisionTechnicianUser(mobile)).resolves.toEqual(user);

    expect(userRep.create).toHaveBeenCalledWith({ data: { mobile, role: Role.Technician } });
    expect(rmqPublisher.publish).toHaveBeenCalledWith(RMQ_P_RK_USER_CREATE, user);
  });

  it('reuses an existing account and assigns it the Technician role without duplicating the user event', async () => {
    const existingUser = { id: 23, mobile, role: Role.Customer };
    const { service, userRep, rmqPublisher } = makeService(existingUser);

    await service.provisionTechnicianUser(mobile);

    expect(userRep.update).toHaveBeenCalledWith({
      where: { id: existingUser.id },
      data: { role: Role.Technician },
    });
    expect(userRep.create).not.toHaveBeenCalled();
    expect(rmqPublisher.publish).not.toHaveBeenCalled();
  });
});
