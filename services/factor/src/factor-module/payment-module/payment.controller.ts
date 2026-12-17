import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { PaymentService } from './payment.service';
import { CreatePaymentDto, UpdatePaymentDto } from './dto/payment.dto';
import { GetManyQueryDto } from '../../common/dto/get-many-query.dto';

// Route surface /payments — wire contract preserved from routes/payment-route.ts:
// GET list/array, POST -> 201 + created payment, PUT -> 200 + empty body
// (legacy res.sendStatus), DELETE -> 204 + empty body. Guarded by default
// (APP_GUARD); permission strings derive from these names
// (factor.PaymentController.GetPayments etc.).
@Controller('payments')
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  // Permission: factor.PaymentController.GetPayments
  @Get()
  async GetPayments(@Query() query: GetManyQueryDto) {
    return this.paymentService.getMany(query);
  }

  // Permission: factor.PaymentController.GetPaymentById
  @Get(':id')
  async GetPaymentById(@Param('id', ParseIntPipe) id: number) {
    return this.paymentService.getById(id);
  }

  // Permission: factor.PaymentController.CreatePayment (201 is Nest's POST default)
  @Post()
  async CreatePayment(@Body() body: CreatePaymentDto) {
    return this.paymentService.create(body);
  }

  // Permission: factor.PaymentController.UpdatePayment
  @HttpCode(200)
  @Put(':id')
  async UpdatePayment(@Param('id', ParseIntPipe) id: number, @Body() body: UpdatePaymentDto) {
    await this.paymentService.update(id, body);
  }

  // Permission: factor.PaymentController.DeletePayment
  @HttpCode(204)
  @Delete(':id')
  async DeletePayment(@Param('id', ParseIntPipe) id: number) {
    await this.paymentService.deleteById(id);
  }
}
