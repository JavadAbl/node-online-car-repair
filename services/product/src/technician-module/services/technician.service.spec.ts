import { TechnicianService } from './technician.service';
import { RMQ_P_RK_TECHNICIAN_CREATE, RMQ_P_RK_TECHNICIAN_USER_CREATE } from 'src/infrastructure-modules/rmq-module/config/rmq.config';

jest.mock('../repository/technician.repository', () => ({
  TechnicianRepository: class TechnicianRepository {},
}));

describe('TechnicianService.create', () => {
  it('stores a technician and requests an associated Technician account using its mobile number', async () => {
    const payload = {
      technicianNumber: 'TECH-301',
      mobile: '09121234567',
      firstName: 'Sam',
      lastName: 'Mechanic',
      profession: 'Auto repair',
      workShift: 'Morning',
    };
    const technician = { id: 301, ...payload };
    const technicianRep = {
      checkDuplicateBy: jest.fn().mockResolvedValue(undefined),
      create: jest.fn().mockResolvedValue(technician),
    };
    const rmqPublisher = { publish: jest.fn().mockResolvedValue(undefined) };
    const service = new TechnicianService(technicianRep as any, rmqPublisher as any);

    await service.create(payload as any);

    expect(technicianRep.create).toHaveBeenCalledWith({ data: payload });
    expect(rmqPublisher.publish).toHaveBeenNthCalledWith(
      1,
      RMQ_P_RK_TECHNICIAN_CREATE,
      technician,
    );
    expect(rmqPublisher.publish).toHaveBeenNthCalledWith(
      2,
      RMQ_P_RK_TECHNICIAN_USER_CREATE,
      { mobile: payload.mobile },
    );
  });
});
