import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { FactorService } from './factor.service';
import { CreateFactorDto } from './dto/create-factor.dto';
import { UpdateFactorDto } from './dto/update-factor.dto';
import { GetManyQueryDto } from '../common/dto/get-many-query.dto';

// Route surface /factors — wire contract preserved from routes/factor-route.ts:
// GET list/array, POST -> 201 + created factor, PUT -> 200 + empty body
// (legacy res.sendStatus), DELETE -> 204 + empty body. Guarded by default
// (APP_GUARD): permissions are derived from these controller+handler names
// (factor.FactorController.GetFactors etc.), which must stay byte-identical
// to the legacy permission registry.
@Controller('factors')
export class FactorController {
  constructor(private readonly factorService: FactorService) {}

  // Permission: factor.FactorController.GetFactors
  @Get()
  async GetFactors(@Query() query: GetManyQueryDto) {
    return this.factorService.getMany(query);
  }

  // Permission: factor.FactorController.GetFactorById
  @Get(':id')
  async GetFactorById(@Param('id', ParseIntPipe) id: number) {
    return this.factorService.getById(id);
  }

  // Permission: factor.FactorController.CreateFactor (201 is Nest's POST default)
  @Post()
  async CreateFactor(@Body() body: CreateFactorDto) {
    return this.factorService.create(body);
  }

  // Permission: factor.FactorController.UpdateFactor
  @HttpCode(200)
  @Put(':id')
  async UpdateFactor(@Param('id', ParseIntPipe) id: number, @Body() body: UpdateFactorDto) {
    await this.factorService.update(id, body);
  }

  // Permission: factor.FactorController.DeleteFactor
  @HttpCode(204)
  @Delete(':id')
  async DeleteFactor(@Param('id', ParseIntPipe) id: number) {
    await this.factorService.deleteById(id);
  }
}
