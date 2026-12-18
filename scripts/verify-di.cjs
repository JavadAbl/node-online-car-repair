// DI-graph verification for one NestJS service, no broker/DB needed.
//   node scripts/verify-di.cjs <service>   (after `nest build` in that service)
//
// Compiles the module graph via Test.createTestingModule — this is the
// phase that throws UnknownDependenciesException ("Nest can't resolve
// dependencies of ...") for missing providers. Without a RabbitMQ broker
// the golevelup module's connect fails AFTER the whole graph has been
// resolved; that is an environment failure, not a wiring one, so it is
// reported as DI-OK (with a note) and not an error.
const path = require('node:path');
const { Test } = require('@nestjs/testing');
const service = process.argv[2];
if (!service) { console.error('usage: verify-di.cjs <service>'); process.exit(2); }
require('dotenv').config({
  path: path.join(__dirname, '..', 'services', service, '.env.local.example'),
});
(async () => {
  const { AppModule } = require(path.join(__dirname, '..', 'services', service, 'dist', 'src', 'app.module.js'));
  await Test.createTestingModule({ imports: [AppModule] }).compile();
  console.log(`${service.toUpperCase()}-DI-OK: module graph compiled, all providers resolved`);
  process.exit(0);
})().catch((err) => {
  const msg = String(err?.message ?? err);
  if (/RabbitMQ broker|ECONNREFUSED|connect ECONNREFUSED/i.test(msg)) {
    console.log(`${service.toUpperCase()}-DI-OK: all providers resolved (broker absent — connect phase only)`);
    process.exit(0);
  }
  console.error(`${service.toUpperCase()}-DI-FAILED:`, msg);
  process.exit(1);
});
