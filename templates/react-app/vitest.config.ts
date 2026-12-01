import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Unit tests run under Vitest. Pure logic (src/lib/, src/boilerplate/) uses the default `node` environment;
 * component/DOM tests can opt into `jsdom` per file with a `// @vitest-environment jsdom` pragma.
 */
export default defineConfig({
  resolve: {
    // The `@/…` import alias from tsconfig.json.
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    environment: "node",
  },
});
