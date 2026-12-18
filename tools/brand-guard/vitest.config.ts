import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "tool-brand-guard",
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
