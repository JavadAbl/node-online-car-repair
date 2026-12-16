import {
  PipeTransform,
  Injectable,
  ArgumentMetadata,
  BadRequestException,
} from "@nestjs/common";
import { plainToClass } from "class-transformer";
import { validate } from "class-validator";

@Injectable()
export class ValidationPipe implements PipeTransform<any> {
  async transform(value: any, { metatype }: ArgumentMetadata) {
    if (!metatype || !this.toValidate(metatype)) {
      return value;
    }
    const object = plainToClass(metatype, value);
    const errors = await validate(object);
    if (errors.length > 0) {
      const messages = errors
        .map((error) => Object.values(error.constraints || {}))
        .flat()
        .filter(Boolean);
      throw new BadRequestException(messages);
    }
    return object;
  }

  private toValidate(metatype: Function): boolean {
    const types: Function[] = [String, Boolean, Number, Array, Object];
    return !types.includes(metatype);
  }
}

@Injectable()
export class NumberPipe implements PipeTransform {
  transform(value: any) {
    if (value === null || value === undefined || value === "") {
      throw new BadRequestException("Value must be a valid number");
    }

    const numValue = Number(value);
    if (Number.isNaN(numValue)) {
      throw new BadRequestException("Value must be a valid number");
    }

    return numValue;
  }
}
