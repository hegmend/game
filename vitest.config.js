// Налаштування тестів: логіка гри перевіряється в Node, без браузера.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.js"],
    environment: "node",
    testTimeout: 60000,
  },
});
