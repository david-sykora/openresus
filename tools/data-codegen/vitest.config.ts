import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "tool-data-codegen",
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
