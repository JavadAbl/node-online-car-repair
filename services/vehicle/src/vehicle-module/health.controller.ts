import { Controller, Get } from '@nestjs/common';
import { Public } from '@car-repair/nest';

/**
 * Public health probe (legacy server.ts registered app.get("/health",
 * { config: { public: true } })). Same response shape as every other
 * service's health route. Through the gateway the wildcard requires JWT, so
 * /health stays unreachable from the public internet — direct container
 * access is the point.
 */
@Public()
@Controller('health')
export class HealthController {
  @Get()
  health() {
    return { status: 'OK', timestamp: new Date().toISOString() };
  }
}
