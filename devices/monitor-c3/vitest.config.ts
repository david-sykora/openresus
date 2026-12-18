import solid from "vite-plugin-solid";
import { defineProject } from "vitest/config";

export default defineProject({
  plugins: [solid()],
  test: {
    name: "device-monitor-c3",
    environment: "jsdom",
    // The device shows the local time of day; one zone with daylight saving time keeps the texts fixed.
    env: { TZ: "Europe/Prague" },
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
