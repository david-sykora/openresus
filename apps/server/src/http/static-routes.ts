import { relative, resolve, sep } from "node:path";

import { fastifyStatic } from "@fastify/static";

import { WEB_ROOT_INDEX_FILE } from "../config/web-root.js";

import type { ServerInstance } from "./server-types.js";
import type { FastifyReply } from "fastify";

/** `Cache-Control` of the content-hashed files under `assets/`. */
export const ASSET_CACHE_CONTROL = "public, max-age=31536000, immutable";

/** `Cache-Control` of `index.html`, which names the current assets and must be revalidated. */
export const INDEX_CACHE_CONTROL = "no-cache";

/** The headers of a request that decide whether it is a page navigation. */
export interface AcceptHeaders {
  /** The `Accept` header. */
  readonly accept?: string | undefined;
}

/** The parts of a request that {@link isClientRoute} reads. */
export interface NavigationRequest {
  /** HTTP method. */
  readonly method: string;
  /** Request URL with the query. */
  readonly url: string;
  /** Request headers. */
  readonly headers: AcceptHeaders;
}

const ASSETS_DIRECTORY = "assets";
const SERVER_PATH_PREFIXES: readonly string[] = ["/api", "/socket.io"];

/** The `Cache-Control` value of a file below the web root, `undefined` for the other files. */
function cacheControlFor(webRoot: string, filePath: string): string | undefined {
  const parts = relative(webRoot, filePath).split(sep);
  if (parts.length === 1 && parts[0] === WEB_ROOT_INDEX_FILE) {
    return INDEX_CACHE_CONTROL;
  }
  return parts[0] === ASSETS_DIRECTORY && parts.length > 1 ? ASSET_CACHE_CONTROL : undefined;
}

/**
 * Serves the built web app with `GET` and `HEAD`: the files of `webRoot` with their
 * cache headers, and `index.html` for the folder itself. Routes of the application are
 * matched first; the plugin adds no rate limit, so static files are never limited.
 * Dot files are not served.
 *
 * Register it after the security headers. {@link isClientRoute} and {@link sendIndexFile}
 * answer the client routes that match no file.
 *
 * @param app - Application to extend.
 * @param webRoot - Absolute path of the folder that holds the built web app.
 */
export function registerStaticRoutes(app: ServerInstance, webRoot: string): void {
  const root = resolve(webRoot);
  void app.register(fastifyStatic, {
    root,
    dotfiles: "ignore",
    setHeaders: (reply: FastifyReply, filePath: string): void => {
      const cacheControl = cacheControlFor(root, filePath);
      if (cacheControl !== undefined) {
        void reply.header("cache-control", cacheControl);
      }
    },
  });
}

/**
 * Tells whether an unmatched request is a page navigation of the web app: a `GET`
 * that accepts `text/html` and is not for `/api` or `/socket.io`.
 *
 * @param request - The request no route and no file answered.
 * @returns `true` when the client route should get `index.html`.
 */
export function isClientRoute(request: NavigationRequest): boolean {
  if (request.method !== "GET" || request.headers.accept?.includes("text/html") !== true) {
    return false;
  }
  const path = request.url.split("?", 1)[0] ?? "";
  return !SERVER_PATH_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/**
 * Answers with `index.html` and status 200 (a client route is a page, not an error).
 *
 * @param reply - The reply of a client route.
 * @returns The reply, being sent.
 */
export function sendIndexFile(reply: FastifyReply): FastifyReply {
  return reply.code(200).sendFile(WEB_ROOT_INDEX_FILE);
}
