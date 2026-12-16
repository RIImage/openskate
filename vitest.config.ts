import path from "path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname),
      // Next.js stubs this at build time; in tests it is an empty module.
      "server-only": path.resolve(__dirname, "lib/test-server-only.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["shared/**/*.test.ts", "lib/**/*.test.ts"],
  },
});
