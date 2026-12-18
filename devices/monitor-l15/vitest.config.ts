import solid from "vite-plugin-solid";
import { defineProject } from "vitest/config";

/** The device shows the local time of day; a fixed zone keeps the tests equal on every machine. */
const TEST_TIME_ZONE = "UTC";

export default defineProject({
  plugins: [solid()],
  test: {
    name: "device-monitor-l15",
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    env: { TZ: TEST_TIME_ZONE },
  },
});
