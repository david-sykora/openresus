import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "tool-link-check",
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
