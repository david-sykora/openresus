import solid from "vite-plugin-solid";
import { defineProject } from "vitest/config";

export default defineProject({
  plugins: [solid()],
  test: {
    name: "web",
    environment: "jsdom",
    setupFiles: ["src/test-setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    // Vitest replaces every CSS import with an empty string unless the file is
    // included here. Tests read the raw stylesheets (`?raw`) of the tokens and the CSS modules.
    css: { include: [/\.css\?raw/] },
  },
});
