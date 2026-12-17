import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type RedisClientType } from 'redis';
import { AppConfig, ConfigType } from '../../common/config/config.type';

/**
 * Redis client for the OTP store (legacy cache-provider.ts): connects on
 * module init, and checkConnection re-opens lazily if the socket dropped —
 * exactly the legacy startCacheClient/cacheCheckConnection pair.
 */
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  readonly client: RedisClientType;

  constructor(configService: ConfigService<ConfigType>) {
    const config = configService.getOrThrow<AppConfig>('app');
    this.client = createClient({
      password: config.REDIS_PASSWORD,
      url: `redis://${config.REDIS_HOST}:${config.REDIS_PORT}`,
    });

    this.client.on('error', (err) => this.logger.error(`Redis Client Error ${err.message}`));
    this.client.on('connect', () => this.logger.log('Redis Client Connected..'));
  }

  async onModuleInit() {
    await this.client.connect();
  }

  async onModuleDestroy() {
    if (this.client.isOpen) await this.client.quit();
  }

  /** Reconnect-on-demand: no-op while the socket is open. */
  async checkConnection() {
    if (!this.client.isOpen) await this.client.connect();
  }
}
