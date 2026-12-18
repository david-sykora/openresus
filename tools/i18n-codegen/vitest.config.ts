import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "tool-i18n-codegen",
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
