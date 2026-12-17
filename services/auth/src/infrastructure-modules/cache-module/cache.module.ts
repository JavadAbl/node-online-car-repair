import { Global, Module } from '@nestjs/common';
import { RedisService } from './redis.service';
import { OtpStore } from './otp.store';

@Global()
@Module({ providers: [RedisService, OtpStore], exports: [RedisService, OtpStore] })
export class CacheModule {}
