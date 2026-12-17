import { Injectable } from '@nestjs/common';
import { buildFindManyArgs } from '@car-repair/data';
import { NotFoundError } from '@car-repair/common';
import { PrismaProvider } from '../../infrastructure-modules/prisma-module/prisma.provider';
import { FactorStatus, PaymentStatus } from 'src/infrastructure/database/generated/prisma/enums';
import { CreatePaymentDto, UpdatePaymentDto } from './dto/payment.dto';

export type PaymentGetManyQuery = {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  search?: string;
};

@Injectable()
export class PaymentService {
  constructor(private readonly prismaProvider: PrismaProvider) {}

  getMany(query: PaymentGetManyQuery) {
    const predicate = buildFindManyArgs(query as any, { searchableFields: ['transactionId'] });
    return this.prismaProvider.payment.findMany(predicate);
  }

  getById(id: number) {
    return this.prismaProvider.payment.findUnique({ where: { id } });
  }

  async create(payload: CreatePaymentDto) {
    const { amount, method, factorId, transactionId, description, status, paidAt } = payload;

    const factor = await this.prismaProvider.factor.findUnique({ where: { id: factorId } });
    if (!factor) {
      throw new Error(`Factor with ID ${factorId} not found`);
    }

    const payment = await this.prismaProvider.payment.create({
      data: {
        amount,
        method,
        factorId,
        transactionId,
        description: description || null,
        status: status || PaymentStatus.PENDING,
        paidAt: paidAt || null,
      },
    });

    await this.updateFactorStatus(factorId);

    return payment;
  }

  async update(id: number, payload: UpdatePaymentDto) {
    const existingPayment = await this.prismaProvider.payment.findUnique({ where: { id } });
    if (!existingPayment) throw new NotFoundError('Service', 'id', id);

    const updatedPayment = await this.prismaProvider.payment.update({ where: { id }, data: payload });

    await this.updateFactorStatus(existingPayment.factorId);

    return updatedPayment;
  }

  async deleteById(id: number) {
    const payment = await this.prismaProvider.payment.findUnique({
      where: { id },
      select: { id: true, factorId: true },
    });
    if (!payment) throw new NotFoundError('Service', 'id', id);

    await this.prismaProvider.payment.delete({ where: { id } });

    // Update factor status after deletion
    await this.updateFactorStatus(payment.factorId);
  }

  // Helper: update factor status based on payment status (legacy logic 1:1)
  private async updateFactorStatus(factorId: number) {
    // Get all payments for this factor
    const payments = await this.prismaProvider.payment.findMany({
      where: { factorId },
      select: { status: true, amount: true },
    });

    if (payments.length === 0) {
      // If no payments exist, set factor status back to ISSUED
      await this.prismaProvider.factor.update({
        where: { id: factorId },
        data: { status: FactorStatus.ISSUED },
      });
      return;
    }

    // Calculate total paid amount
    const totalPaid = payments
      .filter((payment: any) => payment.status === PaymentStatus.COMPLETED)
      .reduce((sum: number, payment: any) => sum + payment.amount, 0);

    // Get factor total amount
    const factor = await this.prismaProvider.factor.findUnique({
      where: { id: factorId },
      select: { totalPrice: true },
    });

    if (!factor) return;

    // Determine factor status based on payment status
    let factorStatus: FactorStatus = FactorStatus.ISSUED; // Default status

    if (totalPaid >= factor.totalPrice) {
      factorStatus = FactorStatus.PAID;
    } else if (totalPaid > 0 && totalPaid < factor.totalPrice) {
      factorStatus = FactorStatus.PARTIALLY_PAID;
    }

    await this.prismaProvider.factor.update({ where: { id: factorId }, data: { status: factorStatus } });
  }
}
