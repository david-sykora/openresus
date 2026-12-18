import solid from "vite-plugin-solid";
import { defineProject } from "vitest/config";

export default defineProject({
  plugins: [solid()],
  test: {
    name: "device-template",
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
