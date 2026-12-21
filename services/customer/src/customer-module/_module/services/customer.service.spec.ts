import { CustomerService } from './customer.service';
import { CustomerRepository } from '../repository/customer.repository';
import { RabbitMQPublisher } from 'src/infrastructure-modules/rmq-module/rmq-publisher.service';
import { RMQ_P_RK_CUSTOMER_CREATE } from 'src/infrastructure-modules/rmq-module/config/rmq.config';

describe('CustomerService user events', () => {
  const makeService = () => {
    const customerRep = {
      checkDuplicateBy: jest.fn().mockResolvedValue(undefined),
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
    };
    const rmqPublisher = { publish: jest.fn().mockResolvedValue(undefined) };
    const service = new CustomerService(customerRep as any, rmqPublisher as any);
    return { service, customerRep, rmqPublisher };
  };

  describe('createUser', () => {
    it('skips non-customer users', async () => {
      const { service, customerRep, rmqPublisher } = makeService();

      await service.createUser({
        id: 23,
        mobile: '09121234567',
        isCustomer: false,
      } as any);

      expect(customerRep.create).not.toHaveBeenCalled();
      expect(rmqPublisher.publish).not.toHaveBeenCalled();
    });

    it('creates a customer row and publishes customer-create for a customer user', async () => {
      const { service, customerRep, rmqPublisher } = makeService();
      const customer = { id: 23, mobile: '09121234567' };
      customerRep.create.mockResolvedValue(customer);

      await service.createUser({
        id: 23,
        mobile: '09121234567',
        isCustomer: true,
      } as any);

      expect(customerRep.create).toHaveBeenCalledWith({
        data: { id: 23, mobile: '09121234567' },
      });
      expect(rmqPublisher.publish).toHaveBeenCalledWith(RMQ_P_RK_CUSTOMER_CREATE, customer);
    });
  });

  describe('updateUser', () => {
    it('is a no-op for non-customer users', async () => {
      const { service, customerRep, rmqPublisher } = makeService();

      await service.updateUser({
        id: 23,
        mobile: '09121234567',
        role: 'Operator' as any,
        isCustomer: false,
      });

      expect(customerRep.findUnique).not.toHaveBeenCalled();
      expect(rmqPublisher.publish).not.toHaveBeenCalled();
    });

    it('creates + publishes the customer when a customer row is missing', async () => {
      const { service, customerRep, rmqPublisher } = makeService();
      const customer = { id: 23, mobile: '09121234567' };
      customerRep.create.mockResolvedValue(customer);

      await service.updateUser({
        id: 23,
        mobile: '09121234567',
        role: 'Operator' as any,
        isCustomer: true,
      });

      expect(customerRep.create).toHaveBeenCalledWith({
        data: { id: 23, mobile: '09121234567' },
      });
      expect(rmqPublisher.publish).toHaveBeenCalledWith(RMQ_P_RK_CUSTOMER_CREATE, customer);
    });

    it('is idempotent when the customer row already exists', async () => {
      const { service, customerRep, rmqPublisher } = makeService();
      customerRep.findUnique.mockResolvedValue({ id: 23, mobile: '09121234567' });

      await service.updateUser({
        id: 23,
        mobile: '09121234567',
        role: 'Technician' as any,
        isCustomer: true,
      });

      expect(customerRep.create).not.toHaveBeenCalled();
      expect(rmqPublisher.publish).not.toHaveBeenCalled();
    });
  });
});
