import solid from "vite-plugin-solid";
import { defineProject } from "vitest/config";

export default defineProject({
  plugins: [solid()],
  test: {
    name: "device-monitor-g1",
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    // Vitest replaces every CSS import with an empty string unless the file is included here.
    // The asset test reads the raw stylesheet of the screen fonts (`?raw`).
    css: { include: [/\.css\?raw/] },
  },
});
