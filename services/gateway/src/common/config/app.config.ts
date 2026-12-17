import { registerAs } from '@nestjs/config';
import Joi from 'joi';
import { nodeEnvs } from './config.type';

export const config = () => ({
  NODE_ENV: process.env.NODE_ENV || 'development',
  HTTP_PORT: parseInt(process.env.HTTP_PORT || '0'),
  HTTP_HOST: process.env.HTTP_HOST!,
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET!,
  AUTH_SERVICE_URL: process.env.AUTH_SERVICE_URL!,
  VEHICLE_SERVICE_URL: process.env.VEHICLE_SERVICE_URL!,
  NOTIFICATION_SERVICE_URL: process.env.NOTIFICATION_SERVICE_URL!,
  CUSTOMER_SERVICE_URL: process.env.CUSTOMER_SERVICE_URL!,
  PRODUCT_SERVICE_URL: process.env.PRODUCT_SERVICE_URL!,
  FACTOR_SERVICE_URL: process.env.FACTOR_SERVICE_URL!,
});

export const appConfig = registerAs('app', config);

export const configValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid(...Object.values(nodeEnvs))
    .default('development'),

  HTTP_PORT: Joi.number().port().required(),
  HTTP_HOST: Joi.string().hostname().required(),
  JWT_ACCESS_SECRET: Joi.string().required(),

  AUTH_SERVICE_URL: Joi.string().uri().required(),
  VEHICLE_SERVICE_URL: Joi.string().uri().required(),
  NOTIFICATION_SERVICE_URL: Joi.string().uri().required(),
  CUSTOMER_SERVICE_URL: Joi.string().uri().required(),
  PRODUCT_SERVICE_URL: Joi.string().uri().required(),
  FACTOR_SERVICE_URL: Joi.string().uri().required(),
});

export const isDev = (process.env.NODE_ENV || 'development') === (nodeEnvs.Development as string);
