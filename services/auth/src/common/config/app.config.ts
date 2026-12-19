import { registerAs } from '@nestjs/config';
import { nodeEnvs } from './config.type';
import Joi from 'joi';

export const config = () => ({
  NODE_ENV: process.env.NODE_ENV || 'development',
  HTTP_PORT: parseInt(process.env.HTTP_PORT || '0'),
  HTTP_HOST: process.env.HTTP_HOST!,
  DATABASE_HOST: process.env.DATABASE_HOST!,
  DATABASE_PORT: parseInt(process.env.DATABASE_PORT || '0'),
  DATABASE_USERNAME: process.env.DATABASE_USERNAME!,
  DATABASE_PASSWORD: process.env.DATABASE_PASSWORD!,
  DATABASE_NAME: process.env.DATABASE_NAME!,
  RABBITMQ_URL: process.env.RABBITMQ_URL!,
  REDIS_HOST: process.env.REDIS_HOST!,
  REDIS_PORT: parseInt(process.env.REDIS_PORT || '0'),
  REDIS_PASSWORD: process.env.REDIS_PASSWORD!,
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET!,
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET!,
  // Optional: fixed OTP code for dev (no SMS provider yet). Empty/unset =
  // real random codes. Ignored unless NODE_ENV=development (otp-mock logic).
  OTP_FIXED_CODE: process.env.OTP_FIXED_CODE || '',
  // Optional: mobile number seeded as the bootstrap Admin at boot.
  // Empty/unset = seed disabled.
  SEED_ADMIN_MOBILE: process.env.SEED_ADMIN_MOBILE || '',
});

export const appConfig = registerAs('app', config);

export const configValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid(...Object.values(nodeEnvs))
    .default('development'),

  HTTP_PORT: Joi.number().port().required(),
  HTTP_HOST: Joi.string().hostname().required(),

  DATABASE_HOST: Joi.string().required(),
  DATABASE_PORT: Joi.number().port().required(),
  DATABASE_USERNAME: Joi.string().required(),
  DATABASE_PASSWORD: Joi.string().required(),
  DATABASE_NAME: Joi.string().required(),

  RABBITMQ: Joi.string(), // informational only; RABBITMQ_URL below is the real one
  RABBITMQ_URL: Joi.string().uri().required(),

  REDIS_HOST: Joi.string().required(),
  REDIS_PORT: Joi.number().port().required(),
  REDIS_PASSWORD: Joi.string().required(),

  JWT_ACCESS_SECRET: Joi.string().required(),
  JWT_REFRESH_SECRET: Joi.string().required(),

  // Keys that may legitimately stay empty (never fail validation for these).
  OTP_FIXED_CODE: Joi.string().allow('').default(''),
  SEED_ADMIN_MOBILE: Joi.string().allow('').default(''),
});

// Evaluated lazily: ConfigModule.forRoot() loads .env only after app.config
// is imported, so a module-level boolean would snapshot an unset NODE_ENV.
export const isDev = () => process.env.NODE_ENV === nodeEnvs.Development;
