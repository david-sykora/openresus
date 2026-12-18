import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "waveforms",
    environment: "node",
    include: ["src/**/*.test.ts"],
    // Generator tests compute minutes of signal; under coverage on a loaded machine they exceed the 5 s default.
    testTimeout: 30_000,
  },
});
