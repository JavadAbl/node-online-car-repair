// Local dev orchestrator: apps run natively on this machine, infra runs in
// Docker (docker compose -f compose.local.yaml up -d).
//
// Probably you want each app in its own terminal instead:
//   npm run dev -w @car-repair/auth
// This helper starts every service via turbo and the client on :3001 so it
// does not collide with the gateway on :3000.
//
// Prerequisites: npm run env:local && npm run infra:up && npm run prisma:generate

import { spawn } from "node:child_process";

const isWin = process.platform === "win32";
const npx = isWin ? "npx.cmd" : "npx";
const npm = isWin ? "npm.cmd" : "npm";

function run(command, args, label) {
  const child = spawn(command, args, { stdio: "inherit", shell: isWin });
  child.on("exit", (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[dev-local] ${label} exited with code ${code}`);
    }
  });
  return child;
}

// Port is pinned in client/package.json (dev: next dev -p 3001) — 3001 so it
// does not collide with the gateway on :3000.
const services = run(npx, ["turbo", "run", "dev", "--filter=!@car-repair/client"], "services");
const client = run(npm, ["run", "dev", "-w", "@car-repair/client"], "client");

function stopAll() {
  services.kill();
  client.kill();
}

process.on("SIGINT", () => {
  stopAll();
  process.exit(0);
});
process.on("SIGTERM", () => {
  stopAll();
  process.exit(0);
});
