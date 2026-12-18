import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "tool-lint-disable-check",
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
