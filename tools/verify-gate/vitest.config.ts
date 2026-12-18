import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "tool-verify-gate",
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
