#!/usr/bin/env node
// scripts/verify-routes.mjs
//
// Route/permission inventory guard for the NestJS migration (see
// docs/nestjs-migration-plan.md §5 checklist item 2).
//
//   node scripts/verify-routes.mjs <service> [--json]
//
// Extracts the HTTP route inventory (method, path, guard) from a service's
// compiled NestJS app by scanning the sources for decorators, and compares
// it against the committed baseline in scripts/route-inventory/<service>.json.
// Exits non-zero when the inventory changed (the diff must be reviewed and
// the baseline re-captured on purpose).
//
// Baselines for the legacy (pre-NestJS) services were captured from their
// route definitions before conversion; the converted service must produce
// the same external surface (method + path + permission string).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const inventoryDir = path.join(root, "scripts", "route-inventory");

// ---------------------------------------------------------------------------
// NestJS source scan: @Controller('prefix') + @Get/@Post/... ('path') +
// @Public()/@AuthenticatedOnly() or derived permission. Best-effort regex
// scan is sufficient for the inventory guard (the authoritative check stays
// the boot-time derive-and-publish against the auth catalog).
// ---------------------------------------------------------------------------

const HTTP_DECORATORS = ["Get", "Post", "Put", "Patch", "Delete", "All", "Head", "Options"];

function scanNestService(serviceDir) {
  const routes = [];
  const files = [];

  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "generated" || entry.name === "node_modules" || entry.name === "dist") continue;
        walk(full);
      } else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".spec.ts") && !entry.name.endsWith(".d.ts")) {
        files.push(full);
      }
    }
  };
  walk(serviceDir);

  for (const file of files) {
    const src = fs.readFileSync(file, "utf8");

    // Strip comments so commented-out decorators are not counted.
    const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

    const controllerMatches = [...code.matchAll(/@Controller\(\s*['"`]([^'"`]*)['"`]\s*\)\s*\n(?:export\s+)?class\s+(\w+)/g)];
    for (const m of controllerMatches) {
      const [, controllerPath, className] = m;

      // Class-level guard decorators (@Public() above @Controller) live
      // BEFORE the class keyword — look back from the controller decorator.
      const classIsPublic = /@Public\(\)/.test(code.slice(Math.max(0, m.index - 200), m.index));

      // Slice the class body (brace matching from the class declaration).
      const classStart = m.index + m[0].length;
      let depth = 0;
      let bodyEnd = classStart;
      for (let i = classStart; code.indexOf("{", classStart) !== -1 && i < code.length; i++) {
        if (code[i] === "{") depth++;
        else if (code[i] === "}") {
          depth--;
          if (depth === 0) {
            bodyEnd = i;
            break;
          }
        }
      }
      const body = code.slice(classStart, bodyEnd);

      for (const verb of HTTP_DECORATORS) {
        // Argument optional: @Get() === @Get('') — both mean the controller root.
        const re = new RegExp(`@(?:${verb})\\(\\s*(?:['"\`]([^'\`\`]*)['"\`]\\s*)?\\)`, "g");
        for (const rm of body.matchAll(re)) {
          const handlerPath = rm[1] ?? "";
          // Look back from the route decorator for the guard decorators that
          // sit between it and the handler (@Public() / @AuthenticatedOnly()).
          const lookback = body.slice(Math.max(0, rm.index - 200), rm.index);
          // The lookback must not cross the PREVIOUS handler's route
          // decorator (e.g. @AuthenticatedOnly() on the handler above must
          // not leak into this one) — guard marks sit between the previous
          // verb decorator and this one.
          const prevVerb = [...body.slice(0, rm.index).matchAll(/@(?:Get|Post|Put|Patch|Delete)\(/g)].pop();
          const marks = prevVerb ? body.slice(prevVerb.index + prevVerb[0].length, rm.index) : lookback;
          const handlerIsPublic = classIsPublic || /@Public\(\)/.test(marks);
          const handlerAuthOnly = !classIsPublic && /@AuthenticatedOnly\(\)/.test(marks);
          routes.push({
            controller: className,
            method: verb.toUpperCase(),
            path: path.posix.join("/", controllerPath, handlerPath || ""),
            guard: handlerIsPublic ? "public" : handlerAuthOnly ? "authenticatedOnly" : "permission",
          });
        }
      }
    }
  }
  routes.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
  return routes;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

const [service, ...flags] = process.argv.slice(2);
if (!service) {
  console.error("usage: node scripts/verify-routes.mjs <service> [--json]");
  process.exit(2);
}

const asJson = flags.includes("--json");
const srcDir = path.join(root, "services", service, "src");
if (!fs.existsSync(srcDir)) {
  console.error(`no such service: ${service}`);
  process.exit(2);
}

const current = scanNestService(srcDir);

if (asJson) {
  console.log(JSON.stringify(current, null, 2));
  process.exit(0);
}

const baselineFile = path.join(inventoryDir, `${service}.json`);
if (!fs.existsSync(baselineFile)) {
  console.log(`no baseline yet for ${service}; current inventory (${current.length} routes):`);
  for (const r of current) console.log(`  ${r.method.padEnd(7)} ${r.path.padEnd(45)} ${r.guard}  (${r.controller})`);
  console.log(`\ncapture with: node scripts/verify-routes.mjs ${service} --json > scripts/route-inventory/${service}.json`);
  process.exit(0);
}

const baseline = JSON.parse(fs.readFileSync(baselineFile, "utf8"));

const key = (r) => `${r.method} ${r.path} ${r.guard}`;
const baseMap = new Map(baseline.map((r) => [key(r), r]));
const curMap = new Map(current.map((r) => [key(r), r]));

const missing = [...baseMap.keys()].filter((k) => !curMap.has(k));
const added = [...curMap.keys()].filter((k) => !baseMap.has(k));

if (missing.length === 0 && added.length === 0) {
  console.log(`✅ ${service}: route inventory matches the baseline (${current.length} routes)`);
  process.exit(0);
}

console.error(`❌ ${service}: route inventory drift`);
for (const m of missing) console.error(`  missing: ${m}`);
for (const a of added) console.error(`  added:   ${a}`);
console.error("\nIf this change is intentional, re-capture the baseline:");
console.error(`  node scripts/verify-routes.mjs ${service} --json > scripts/route-inventory/${service}.json`);
process.exit(1);
