// Copies committed env templates to the gitignored files the selected
// workflow consumes. Never overwrites an existing file.
//
//   node scripts/prepare-env.mjs local   -> services/*/.env + client/.env + .env
//   node scripts/prepare-env.mjs dev     -> services/*/.env.docker + client/.env.docker + .env
//   node scripts/prepare-env.mjs prod    -> services/*/.env.prod + .env

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mode = process.argv[2];

if (mode !== "local" && mode !== "dev" && mode !== "prod") {
  console.error("usage: node scripts/prepare-env.mjs <local|dev|prod>");
  process.exit(1);
}

const services = ["auth", "customer", "product", "factor", "vehicle", "notification", "gateway"];
const pairs = [];
if (mode === "local") {
  for (const s of services) pairs.push([`services/${s}/.env.local.example`, `services/${s}/.env`]);
  pairs.push(["client/.env.local.example", "client/.env"]);
  pairs.push([".env.local.example", ".env"]);
} else if (mode === "dev") {
  for (const s of services) pairs.push([`services/${s}/.env.docker.example`, `services/${s}/.env.docker`]);
  pairs.push(["client/.env.docker.example", "client/.env.docker"]);
  pairs.push([".env.docker.example", ".env"]);
} else {
  for (const s of services) pairs.push([`services/${s}/.env.prod.example`, `services/${s}/.env.prod`]);
  pairs.push([".env.prod.example", ".env"]);
}

let copied = 0;
for (const [from, to] of pairs) {
  const src = path.join(root, from);
  const dst = path.join(root, to);
  if (!fs.existsSync(src)) continue;
  if (fs.existsSync(dst)) {
    console.log(`skip  ${to} (already exists)`);
    continue;
  }
  fs.copyFileSync(src, dst);
  console.log(`write ${to}`);
  copied++;
}
console.log(`\n${copied} file(s) created for "${mode}".`);
