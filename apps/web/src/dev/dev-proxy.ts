import type { ProxyOptions } from "vite";

/** Where the session server listens in development: the default `HOST` and `PORT` of the server. */
export const DEFAULT_DEV_SERVER_URL = "http://127.0.0.1:3000";

/** The development proxy: the paths of the web app that the session server answers. */
export type DevProxy = Readonly<Record<string, ProxyOptions>>;

/**
 * The proxy of the Vite development server. The web app calls the session
 * server on the origin it was loaded from, so `vite dev` forwards `/api` and
 * the Socket.IO paths (including the WebSocket upgrade) to the server. The
 * `Origin` header stays the one of the page, so it has to match `PUBLIC_ORIGIN`
 * of the server (`http://localhost:5173` in `.env.example`).
 *
 * @param serverUrl - The address of the session server; the default address when absent or empty.
 */
export function createDevProxy(serverUrl: string | undefined): DevProxy {
  const target = serverUrl === undefined || serverUrl === "" ? DEFAULT_DEV_SERVER_URL : serverUrl;
  return {
    "/api": { target },
    "/socket.io": { target, ws: true },
  };
}
