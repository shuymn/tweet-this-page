import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

export default defineConfig({
  resolve: { alias: { "#i18n": resolve(".wxt/i18n/index.ts") } },
  test: { include: ["src/**/*.test.ts"], environment: "happy-dom" },
});
