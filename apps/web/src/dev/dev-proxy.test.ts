import { describe, expect, it } from "vitest";

import { DEFAULT_DEV_SERVER_URL, createDevProxy } from "./dev-proxy.js";

describe("development proxy", () => {
  it("forwards the API and Socket.IO with the WebSocket upgrade to the default server", () => {
    expect(createDevProxy(undefined)).toEqual({
      "/api": { target: "http://127.0.0.1:3000" },
      "/socket.io": { target: "http://127.0.0.1:3000", ws: true },
    });
    expect(DEFAULT_DEV_SERVER_URL).toBe("http://127.0.0.1:3000");
  });

  it("forwards to the server address that was configured", () => {
    const proxy = createDevProxy("http://127.0.0.1:4000");
    expect(proxy["/api"]?.target).toBe("http://127.0.0.1:4000");
    expect(proxy["/socket.io"]?.target).toBe("http://127.0.0.1:4000");
    expect(proxy["/socket.io"]?.ws).toBe(true);
  });

  it("uses the default address for an empty value", () => {
    expect(createDevProxy("")["/api"]?.target).toBe(DEFAULT_DEV_SERVER_URL);
  });
});
