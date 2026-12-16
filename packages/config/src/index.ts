import dotenv from "dotenv";

/** Loads `.env` (if present) into process.env. Safe to call more than once. */
export function loadEnv(): void {
  dotenv.config();
}

/**
 * Validates a service config object the same way every ESM service did
 * historically: any missing/empty key (except `optionalKeys`) logs an error and
 * exits the process.
 */
export function validateConfig(
  config: Record<string, unknown>,
  optionalKeys: Iterable<string> = [],
): void {
  const optional = new Set(optionalKeys);
  for (const [key, value] of Object.entries(config)) {
    if (optional.has(key)) continue;
    if (!value) {
      console.error(`❌ Error: Environment variable "${key}" is missing or empty.`);
      process.exit(1);
    }
  }
}
