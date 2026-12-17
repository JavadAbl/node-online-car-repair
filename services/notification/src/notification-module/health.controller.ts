import { Controller, Get } from '@nestjs/common';
import { Public } from '@car-repair/nest';

/**
 * Minimal HTTP surface (the legacy service exposed no HTTP routes at all):
 * a public /health probe so Docker/monitoring can target :3026/health
 * directly. Through the gateway the wildcard route requires a JWT, so this
 * stays unreachable from the public internet — direct container access is
 * the point. @Public() skips the APP_GUARD; here it also documents intent
 * even though this service registers no guard.
 */
@Public()
@Controller('health')
export class HealthController {
  @Get()
  health() {
    return { status: 'OK', timestamp: new Date().toISOString() };
  }
}
