import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "tool-landing-pictures",
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
