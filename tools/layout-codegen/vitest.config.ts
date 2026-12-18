import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "tool-layout-codegen",
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
