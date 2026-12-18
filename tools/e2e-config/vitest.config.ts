import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "tool-e2e-config",
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
