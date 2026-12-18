import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "tool-license-check",
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
