import { plainToInstance } from 'class-transformer';
import { validateOrReject } from 'class-validator';

export { getFileExtension, getFileNameAndExt, enumToObject } from '@car-repair/common';

export async function validateOrRejectObject<T extends object>(model: new () => T, obj: object) {
  const instance = plainToInstance(model, obj, { excludeExtraneousValues: true });
  await validateOrReject(instance);
  return instance;
}
