/** Jest config for @car-repair/nest unit tests (ts-jest, ESM-style TS sources). */
export default {
  testEnvironment: "node",
  rootDir: "src",
  moduleFileExtensions: ["js", "json", "ts"],
  testRegex: ".*\\.spec\\.ts$",
  // The sources use nodenext-style `.js` specifiers that point at `.ts` files.
  moduleNameMapper: {
    "^(\\.{1,2}/.*)\\.js$": "$1",
    // Workspace packages are ESM+CJS dual builds; jest runs CJS, so point the
    // bare specifier at the CJS dist output (symlinked at the repo root).
    "^@car-repair/common$": "<rootDir>/../../../packages/common/dist/cjs/index.js",
  },
  transform: {
    // Only transform TS sources; skip .js (mapped workspace dist files).
    "^.+\\.ts$": [
      "ts-jest",
      {
        tsconfig: {
          // Transpile to CJS for the Jest runtime (this package is ESM at
          // build time via tsc, but jest executes the transform output).
          module: "commonjs",
          moduleResolution: "node",
          target: "ES2023",
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
          esModuleInterop: true,
        },
      },
    ],
  },
};
