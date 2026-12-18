import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "scenario-engine",
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
