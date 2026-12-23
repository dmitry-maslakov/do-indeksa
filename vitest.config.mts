import { defineConfig } from "vitest/config";
import { publicContent } from "./vitest.setup";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      "server-only": new URL(
        "node_modules/server-only/empty.js",
        import.meta.url,
      ).pathname,
      "content-collections": new URL(
        `${publicContent}/index.js`,
        import.meta.url,
      ).pathname,
    },
  },
  test: {
    dir: "src",
    globalSetup: "vitest.setup.ts",
    server: { deps: { inline: ["next-intl"] } },
    projects: [
      {
        extends: true,
        test: { name: "unit", exclude: ["**/*.db.test.ts"] },
      },
      {
        extends: true,
        test: {
          name: "db",
          include: ["**/*.db.test.ts"],
          fileParallelism: false,
          env: {
            BETTER_AUTH_SECRET: "test-only-secret-test-only-secret",
            BETTER_AUTH_URL: "http://localhost:3000",
            GOOGLE_CLIENT_ID: "test",
            GOOGLE_CLIENT_SECRET: "test",
          },
        },
      },
    ],
  },
});
