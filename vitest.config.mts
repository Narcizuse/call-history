import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Тесты: Node.js, без браузера. База — PGlite в памяти (tests/helpers/db.ts).
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    reporters: ["verbose"], // в выводе видно название каждой проверки
    include: ["tests/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
