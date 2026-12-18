import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "tool-verify-runner",
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
