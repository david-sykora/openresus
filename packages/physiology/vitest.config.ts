import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "physiology",
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
