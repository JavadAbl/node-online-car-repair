import { Controller, Get } from '@nestjs/common';
import { Public } from '@car-repair/nest';

/**
 * Public health probe (legacy compose/monitoring surface; auth's server.ts
 * had no explicit /health but the gateway wildcard expects the service to be
 * up — the route is additive, like factor/vehicle).
 */
@Public()
@Controller('health')
export class HealthController {
  @Get()
  health() {
    return { status: 'OK', timestamp: new Date().toISOString() };
  }
}
