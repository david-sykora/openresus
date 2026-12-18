import { defineConfig, loadEnv } from "vite";
import solid from "vite-plugin-solid";

import webPackage from "./package.json" with { type: "json" };
import { createDevProxy } from "./src/dev/dev-proxy.js";
import { thirdPartyNotices } from "./src/notices/notices-plugin.js";

export default defineConfig(({ mode }) => {
  // The address of the session server is OPENRESUS_DEV_SERVER_URL; it comes from the shell or from `apps/web/.env.local`.
  const env = loadEnv(mode, ".", "OPENRESUS_DEV_");
  return {
    define: { OPENRESUS_WEB_VERSION: JSON.stringify(webPackage.version) },
    plugins: [solid(), thirdPartyNotices()],
    server: { proxy: { ...createDevProxy(env["OPENRESUS_DEV_SERVER_URL"]) } },
  };
});
