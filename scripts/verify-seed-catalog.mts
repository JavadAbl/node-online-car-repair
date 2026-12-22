// Validates the auth seed's pure logic (catalog derivation + grant wiring)
// without a database, by transpiling services/auth/prisma/seed.ts with the
// same tsx esbuild path `prisma db seed` uses, but with the PrismaClient
// construction swapped for an in-memory stub. Run: npx tsx scripts/verify-seed-catalog.mts
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const seedPath = join(process.cwd(), 'services/auth/prisma/seed.ts');
let src = readFileSync(seedPath, 'utf8');

// Swap the client construction (from "const url =" through the closing of
// the PrismaClient call) for the stub; drop the now-unused imports.
const constructionStart = src.indexOf('// The prisma.config.ts datasource URL');
const constructionEnd = src.indexOf('});', constructionStart) + 3;
if (constructionStart < 0 || constructionEnd < 4) throw new Error('construction block not found');

// Build the stubbed source: replace the client construction with the stub
// AND strip/inline the imports (they live before constructionStart, so the
// replacements must be applied to the ASSEMBLED string).
const stubbed = (src
  .slice(0, constructionStart)
  + 'const prisma = createStubClient();\n'
  + src.slice(constructionEnd))
  .replace(/import \{ PrismaMariaDb \}[^;]+;\n/, '')
  .replace(/import \{ PrismaClient \}[^;]+;\n/, '')
  .replace(
    /import \{ Role \}[^;]+;\n/,
    'const Role = { Admin: "Admin", Customer: "Customer", Operator: "Operator", Technician: "Technician" } as const;\n',
  )
  + `
// --- in-memory stub mirroring the auth schema's catalog + grants ---
function createStubClient() {
  const permissionReference = new Map();
  const rolePermission = new Set();
  const log = [];
  const client = {
    permissionReference: {
      upsert: async ({ where, update, create }) => {
        log.push(\`upsert \${where.name}\`);
        permissionReference.set(where.name, { ...create, ...update });
      },
    },
    rolePermission: {
      deleteMany: async ({ where }) => {
        let n = 0;
        for (const g of [...rolePermission]) if (where.role.in.includes(g.role)) { rolePermission.delete(g); n++; }
        log.push(\`deleteMany role in [\${where.role.in}]\`);
        return { count: n };
      },
      createMany: async ({ data }) => {
        for (const g of data) {
          if (!permissionReference.has(g.permissionName)) {
            throw new Error(\`grant references unknown permission: \${g.permissionName}\`);
          }
          rolePermission.add(\`\${g.role}:\${g.permissionName}\`);
        }
        log.push(\`createMany \${data.length}\`);
        return { count: data.length };
      },
    },
    $connect: async () => {},
    $disconnect: async () => {},
  };
  client.__inspect = () => ({
    catalogSize: permissionReference.size,
    grantCount: rolePermission.size,
    log: log.slice(0, 5),
    hasServiceRoots: ['auth', 'customer', 'factor', 'vehicle', 'product'].every((n) =>
      permissionReference.has(n) && permissionReference.get(n).type === 'Service'),
  });
  return client;
}

(async () => {
  await main();
  const result = (prisma as any).__inspect();
  console.log(JSON.stringify(result, null, 2));
  if (!result.hasServiceRoots || result.grantCount === 0) {
    console.error('VALIDATION FAILED');
    process.exit(1);
  }
  console.log('VALIDATION PASSED');
})();
`;

const dir = mkdtempSync(join(tmpdir(), 'seed-validate-'));
const tmp = join(dir, 'seed.stub.ts');
writeFileSync(tmp, stubbed);

// Run with the same tsx the seed command uses.
const r = spawnSync('npx', ['tsx', tmp], { encoding: 'utf8', cwd: process.cwd() });
console.log(r.stdout);
if (r.status !== 0) {
  console.error(r.stderr);
  process.exit(r.status ?? 1);
}
