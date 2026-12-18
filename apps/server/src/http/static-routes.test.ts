import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { io } from "socket.io-client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ApiErrorSchema } from "@openresus/protocol";

import { WEB_ROOT_INDEX_FILE } from "../config/web-root.js";
import { startGatewayServer } from "../realtime/fixtures.test-support.js";
import { NOT_FOUND_BODY } from "./error-mapping.js";
import { createTestServer } from "./fixtures.test-support.js";
import { CATALOGUE_LIMIT } from "./rate-limit.js";
import { ASSET_CACHE_CONTROL, INDEX_CACHE_CONTROL, isClientRoute } from "./static-routes.js";

import type { GatewayHarness } from "../realtime/fixtures.test-support.js";
import type { TestServer } from "./fixtures.test-support.js";
import type { NavigationRequest } from "./static-routes.js";
import type { Socket } from "socket.io-client";

const INDEX_HTML = "<!doctype html><title>fixture</title>";
const ASSET_JS = "export const answer = 42;\n";
const ASSET_PATH = "/assets/app-abc123.js";
const HTML_ACCEPT = "text/html,application/xhtml+xml";
const MANY_REQUESTS = CATALOGUE_LIMIT * 4;
const STATUS_OK = 200;
const STATUS_NOT_FOUND = 404;
const STATUS_RATE_LIMITED = 429;

let webRoot = "";
let server: TestServer | undefined;

function startServer(withWebRoot: boolean): TestServer {
  server = createTestServer(withWebRoot ? { config: { webRoot } } : {});
  return server;
}

beforeEach(() => {
  webRoot = mkdtempSync(join(tmpdir(), "openresus-web-root-"));
  mkdirSync(join(webRoot, "assets"));
  writeFileSync(join(webRoot, WEB_ROOT_INDEX_FILE), INDEX_HTML);
  writeFileSync(join(webRoot, "assets", "app-abc123.js"), ASSET_JS);
  writeFileSync(join(webRoot, "robots.txt"), "User-agent: *\n");
  writeFileSync(join(webRoot, ".secret"), "hidden\n");
});

afterEach(async () => {
  await server?.close();
  server = undefined;
  rmSync(webRoot, { recursive: true, force: true });
});

describe("static files", () => {
  it("serves index.html at / with no-cache", async () => {
    const response = await startServer(true).app.inject({ method: "GET", url: "/" });
    expect(response.statusCode).toBe(STATUS_OK);
    expect(response.body).toBe(INDEX_HTML);
    expect(response.headers["cache-control"]).toBe(INDEX_CACHE_CONTROL);
    expect(response.headers["content-type"]).toContain("text/html");
  });

  it("serves index.html by name with no-cache", async () => {
    const response = await startServer(true).app.inject({ method: "GET", url: "/index.html" });
    expect(response.statusCode).toBe(STATUS_OK);
    expect(response.headers["cache-control"]).toBe(INDEX_CACHE_CONTROL);
  });

  it("serves files under assets/ as immutable for a year", async () => {
    const response = await startServer(true).app.inject({ method: "GET", url: ASSET_PATH });
    expect(response.statusCode).toBe(STATUS_OK);
    expect(response.body).toBe(ASSET_JS);
    expect(response.headers["cache-control"]).toBe(ASSET_CACHE_CONTROL);
    expect(ASSET_CACHE_CONTROL).toBe("public, max-age=31536000, immutable");
  });

  it("answers HEAD with the headers and no body", async () => {
    const response = await startServer(true).app.inject({ method: "HEAD", url: ASSET_PATH });
    expect(response.statusCode).toBe(STATUS_OK);
    expect(response.body).toBe("");
    expect(response.headers["cache-control"]).toBe(ASSET_CACHE_CONTROL);
    expect(response.headers["content-length"]).toBe(String(ASSET_JS.length));
  });

  it("gives other files no immutable and no no-cache header", async () => {
    const response = await startServer(true).app.inject({ method: "GET", url: "/robots.txt" });
    expect(response.statusCode).toBe(STATUS_OK);
    expect(response.headers["cache-control"]).not.toBe(ASSET_CACHE_CONTROL);
    expect(response.headers["cache-control"]).not.toBe(INDEX_CACHE_CONTROL);
  });

  it("does not serve dot files or files outside the root", async () => {
    const { app } = startServer(true);
    const dotFile = await app.inject({ method: "GET", url: "/.secret" });
    const traversal = await app.inject({ method: "GET", url: "/assets/..%2f..%2fetc/passwd" });
    expect(dotFile.statusCode).toBe(STATUS_NOT_FOUND);
    expect(dotFile.json()).toEqual(NOT_FOUND_BODY);
    expect(traversal.statusCode).toBeGreaterThanOrEqual(400);
  });

  it("has no static route when WEB_ROOT is unset", async () => {
    const { app } = startServer(false);
    const root = await app.inject({ method: "GET", url: "/", headers: { accept: HTML_ACCEPT } });
    const asset = await app.inject({ method: "GET", url: ASSET_PATH });
    expect(root.statusCode).toBe(STATUS_NOT_FOUND);
    expect(root.json()).toEqual(NOT_FOUND_BODY);
    expect(asset.statusCode).toBe(STATUS_NOT_FOUND);
    expect(app.hasDecorator("sendFile")).toBe(false);
  });
});

describe("client route fallback", () => {
  it("answers a client route that accepts HTML with index.html and status 200", async () => {
    const response = await startServer(true).app.inject({
      method: "GET",
      url: "/d/ABC123?x=1",
      headers: { accept: HTML_ACCEPT },
    });
    expect(response.statusCode).toBe(STATUS_OK);
    expect(response.body).toBe(INDEX_HTML);
    expect(response.headers["cache-control"]).toBe(INDEX_CACHE_CONTROL);
  });

  it("keeps the JSON 404 for an unknown /api path, also for a browser", async () => {
    const { app } = startServer(true);
    for (const url of ["/api/unknown", "/api", "/api/sessions/x/unknown?y=1"]) {
      const response = await app.inject({ method: "GET", url, headers: { accept: HTML_ACCEPT } });
      expect(response.statusCode).toBe(STATUS_NOT_FOUND);
      expect(ApiErrorSchema.parse(response.json())).toEqual(NOT_FOUND_BODY);
    }
  });

  it("keeps the JSON 404 for an unknown /socket.io path that accepts HTML", async () => {
    const response = await startServer(true).app.inject({
      method: "GET",
      url: "/socket.io/unknown",
      headers: { accept: HTML_ACCEPT },
    });
    expect(response.statusCode).toBe(STATUS_NOT_FOUND);
    expect(response.json()).toEqual(NOT_FOUND_BODY);
  });

  it("keeps the JSON 404 for a missing path without Accept text/html", async () => {
    const { app } = startServer(true);
    const none = await app.inject({ method: "GET", url: "/d/ABC123" });
    const json = await app.inject({
      method: "GET",
      url: "/assets/missing.js",
      headers: { accept: "application/json" },
    });
    expect(none.statusCode).toBe(STATUS_NOT_FOUND);
    expect(none.json()).toEqual(NOT_FOUND_BODY);
    expect(json.statusCode).toBe(STATUS_NOT_FOUND);
    expect(json.json()).toEqual(NOT_FOUND_BODY);
  });

  it("gives only GET the fallback: a POST to a client route is the JSON 404", async () => {
    const response = await startServer(true).app.inject({
      method: "POST",
      url: "/d/ABC123",
      headers: { accept: HTML_ACCEPT },
    });
    expect(response.statusCode).toBe(STATUS_NOT_FOUND);
    expect(response.json()).toEqual(NOT_FOUND_BODY);
  });

  it("does not answer the fallback when WEB_ROOT is unset", async () => {
    const response = await startServer(false).app.inject({
      method: "GET",
      url: "/d/ABC123",
      headers: { accept: HTML_ACCEPT },
    });
    expect(response.statusCode).toBe(STATUS_NOT_FOUND);
    expect(response.json()).toEqual(NOT_FOUND_BODY);
  });

  it("still answers /api/health from the API when the web app is served", async () => {
    const response = await startServer(true).app.inject({
      method: "GET",
      url: "/api/health",
      headers: { accept: HTML_ACCEPT },
    });
    expect(response.statusCode).toBe(STATUS_OK);
    expect(response.json()).toMatchObject({ status: "ok" });
  });
});

describe("isClientRoute", () => {
  function requestOf(method: string, url: string, accept: string | undefined): NavigationRequest {
    return { method, url, headers: { accept } };
  }

  it("treats /apiary and /socket.iox as client routes, /api and /socket.io/ as server paths", () => {
    expect(isClientRoute(requestOf("GET", "/apiary", HTML_ACCEPT))).toBe(true);
    expect(isClientRoute(requestOf("GET", "/socket.iox", HTML_ACCEPT))).toBe(true);
    expect(isClientRoute(requestOf("GET", "/api", HTML_ACCEPT))).toBe(false);
    expect(isClientRoute(requestOf("GET", "/api?x=1", HTML_ACCEPT))).toBe(false);
    expect(isClientRoute(requestOf("GET", "/socket.io/", HTML_ACCEPT))).toBe(false);
  });

  it("needs a GET that accepts text/html", () => {
    expect(isClientRoute(requestOf("HEAD", "/d/X", HTML_ACCEPT))).toBe(false);
    expect(isClientRoute(requestOf("GET", "/d/X", undefined))).toBe(false);
    expect(isClientRoute(requestOf("GET", "/d/X", "*/*"))).toBe(false);
  });
});

describe("rate limits with the web app", () => {
  it("never limits static files and the fallback, while the API limit still applies", async () => {
    const { app } = startServer(true);
    for (let index = 0; index < MANY_REQUESTS; index += 1) {
      const file = await app.inject({ method: "GET", url: ASSET_PATH });
      const route = await app.inject({
        method: "GET",
        url: `/d/ROUTE${String(index)}`,
        headers: { accept: HTML_ACCEPT },
      });
      expect(file.statusCode).toBe(STATUS_OK);
      expect(route.statusCode).toBe(STATUS_OK);
    }
    const statuses: number[] = [];
    for (let index = 0; index <= CATALOGUE_LIMIT; index += 1) {
      statuses.push((await app.inject({ method: "GET", url: "/api/rhythms" })).statusCode);
    }
    expect(statuses.slice(0, CATALOGUE_LIMIT)).toEqual(
      Array.from({ length: CATALOGUE_LIMIT }, () => STATUS_OK),
    );
    expect(statuses.at(-1)).toBe(STATUS_RATE_LIMITED);
  });
});

describe("Socket.IO with the web app", () => {
  let gateway: GatewayHarness | undefined;
  let polling: Socket | undefined;

  afterEach(async () => {
    polling?.disconnect();
    polling = undefined;
    await gateway?.close();
    gateway = undefined;
  });

  it("connects over the WebSocket and joins a session while WEB_ROOT is set", async () => {
    gateway = await startGatewayServer({ config: { webRoot } });
    const session = await gateway.createSession();
    const device = await gateway.joinDevice(session);
    expect(device.socket.io.engine.transport.name).toBe("websocket");
    const page = await fetch(`${gateway.address}/d/${session.sessionCode}`, {
      headers: { accept: HTML_ACCEPT },
    });
    expect(await page.text()).toBe(INDEX_HTML);
  });

  it("connects over long polling while WEB_ROOT is set", async () => {
    gateway = await startGatewayServer({ config: { webRoot } });
    const socket = io(`${gateway.address}/session`, {
      forceNew: true,
      reconnection: false,
      transports: ["polling"],
    });
    polling = socket;
    await new Promise<void>((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("connect_error", reject);
    });
    expect(socket.io.engine.transport.name).toBe("polling");
  });

  it("upgrades a polling connection to the WebSocket while WEB_ROOT is set", async () => {
    gateway = await startGatewayServer({ config: { webRoot } });
    const socket = io(`${gateway.address}/session`, {
      forceNew: true,
      reconnection: false,
      transports: ["polling", "websocket"],
    });
    polling = socket;
    await new Promise<void>((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("connect_error", reject);
    });
    await new Promise<void>((resolve) => {
      // The upgrade may already be done when the connection is reported.
      if (socket.io.engine.transport.name === "websocket") {
        resolve();
        return;
      }
      socket.io.engine.once("upgrade", () => {
        resolve();
      });
    });
    expect(socket.io.engine.transport.name).toBe("websocket");
  });
});
