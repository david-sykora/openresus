import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "tool-playwright-image-check",
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
