import { defineConfig } from "tsup";

export default defineConfig([
  // Library entry: dual CJS + ESM with type declarations
  {
    entry: { index: "src/index.ts" },
    format: ["cjs", "esm"],
    dts: true,
    clean: true,
    sourcemap: true,
    platform: "node",
    target: "node18",
    outDir: "dist",
  },
  // CLI entry: CJS, commander bundled in, shebang prepended
  // Using CJS avoids ESM + dynamic-require interop issues with Node built-ins
  {
    entry: { cli: "src/cli.ts" },
    format: ["cjs"],
    dts: false,
    clean: false,
    sourcemap: false,
    platform: "node",
    target: "node18",
    outDir: "dist",
    noExternal: ["commander"],
    banner: {
      js: "#!/usr/bin/env node",
    },
  },
]);
