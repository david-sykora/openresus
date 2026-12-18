import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "tool-waveform-render",
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
