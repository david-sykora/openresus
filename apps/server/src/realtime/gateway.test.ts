import { afterEach, describe, expect, it } from "vitest";

import { ackResultSchema, TimeSyncAckSchema } from "@openresus/protocol";

import { BODY_LIMIT_BYTES } from "../http/create-server.js";
import { TEST_PUBLIC_ORIGIN } from "../http/fixtures.test-support.js";
import {
  FIRST_CLIENT_ID,
  deviceJoin,
  loggedAt,
  startGatewayServer,
  WARN_LEVEL,
  ERROR_LEVEL,
} from "./fixtures.test-support.js";
import { isOriginAllowed, MAX_SOCKET_MESSAGE_BYTES, SESSION_NAMESPACE } from "./gateway.js";
import {
  DEVICE_MESSAGES_PER_SECOND,
  MESSAGE_BURST_SECONDS,
  REFUSAL_LIMIT,
} from "./socket-guard.js";

import type { TestServerOptions } from "../http/fixtures.test-support.js";
import type { GatewayHarness } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];
const FOREIGN_ORIGIN = "http://other.example";
const LAN_ORIGIN = "http://192.168.1.20:5173";
const TimeSyncResultSchema = ackResultSchema(TimeSyncAckSchema);

async function start(options: TestServerOptions = {}): Promise<GatewayHarness> {
  const harness = await startGatewayServer(options);
  OPEN.push(harness);
  return harness;
}

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

describe("socket gateway: connection", () => {
  it("serves the /session namespace on the application's HTTP server", async () => {
    const harness = await start();
    const client = await harness.connect();
    expect(SESSION_NAMESPACE).toBe("/session");
    expect(client.socket.connected).toBe(true);
  });

  it("accepts the configured public origin and clients that send no origin", async () => {
    const harness = await start();
    const browser = await harness.connect({ headers: { Origin: TEST_PUBLIC_ORIGIN } });
    const native = await harness.connect();
    expect(browser.socket.connected).toBe(true);
    expect(native.socket.connected).toBe(true);
  });

  it("accepts every configured origin and refuses one that is not on the list", async () => {
    const harness = await start({ config: { publicOrigins: [TEST_PUBLIC_ORIGIN, LAN_ORIGIN] } });
    const local = await harness.connect({ headers: { Origin: TEST_PUBLIC_ORIGIN } });
    const lan = await harness.connect({ headers: { Origin: LAN_ORIGIN } });
    const reason = await harness.connectRefused({ headers: { Origin: FOREIGN_ORIGIN } });
    expect(local.socket.connected).toBe(true);
    expect(lan.socket.connected).toBe(true);
    expect(reason.length).toBeGreaterThan(0);
  });

  it("refuses a connection from another origin", async () => {
    const harness = await start();
    const reason = await harness.connectRefused({ headers: { Origin: FOREIGN_ORIGIN } });
    expect(reason.length).toBeGreaterThan(0);
  });

  it("decides about an origin: none or the public one pass, others do not", () => {
    expect(isOriginAllowed(undefined, [TEST_PUBLIC_ORIGIN])).toBe(true);
    expect(isOriginAllowed(TEST_PUBLIC_ORIGIN, [TEST_PUBLIC_ORIGIN])).toBe(true);
    expect(isOriginAllowed(FOREIGN_ORIGIN, [TEST_PUBLIC_ORIGIN])).toBe(false);
    expect(isOriginAllowed("null", [TEST_PUBLIC_ORIGIN])).toBe(false);
    expect(isOriginAllowed(LAN_ORIGIN, [TEST_PUBLIC_ORIGIN, LAN_ORIGIN])).toBe(true);
    expect(isOriginAllowed(FOREIGN_ORIGIN, [])).toBe(false);
  });

  it("limits a socket message to 64 KiB, the same as the HTTP body limit", () => {
    expect(MAX_SOCKET_MESSAGE_BYTES).toBe(65_536);
    expect(MAX_SOCKET_MESSAGE_BYTES).toBe(BODY_LIMIT_BYTES);
  });

  it("closes a connection that sends a message over 64 KiB", async () => {
    const harness = await start();
    const client = await harness.connect();
    client.send("session:join", "x".repeat(MAX_SOCKET_MESSAGE_BYTES + 1));
    expect((await client.closed()).length).toBeGreaterThan(0);
    const other = await harness.connect();
    expect(other.socket.connected).toBe(true);
  });

  it("answers an unknown event with invalidPayload and logs a warning", async () => {
    const harness = await start();
    const client = await harness.connect();
    const ack = await client.request("session:destroy", { any: "thing" });
    expect(ack).toEqual({ ok: false, error: "invalidPayload", message: "Unknown event" });
    const [warning] = loggedAt(harness, WARN_LEVEL);
    expect(warning).toMatchObject({ event: "session:destroy", error: "invalidPayload" });
    expect(JSON.stringify(warning)).not.toContain("thing");
  });

  it("ignores an unknown event that has no acknowledgement callback", async () => {
    const harness = await start();
    const client = await harness.connect();
    client.send("session:destroy", 42);
    const ack = await client.request("session:destroy", 42);
    expect(ack).toMatchObject({ ok: false });
    expect(loggedAt(harness, WARN_LEVEL)).toHaveLength(2);
    expect(client.socket.connected).toBe(true);
  });
});

describe("socket gateway: limits of a socket", () => {
  it("answers rateLimited to a device that sends more than its burst of 60 messages at once", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const client = await harness.joinDevice(session);
    // The join was the first message of the burst.
    const burst = DEVICE_MESSAGES_PER_SECOND * MESSAGE_BURST_SECONDS;
    for (let message = 1; message < burst; message += 1) {
      expect(await client.request("time:sync", { clientSentAt: 1 })).toMatchObject({ ok: true });
    }
    expect(await client.request("time:sync", { clientSentAt: 1 })).toEqual({
      ok: false,
      error: "rateLimited",
      message: "Too many messages",
    });
    harness.clock.advanceBy(1000);
    expect(await client.request("time:sync", { clientSentAt: 1 })).toMatchObject({ ok: true });
  });

  it("logs at most 64 characters of an unknown event name", async () => {
    const harness = await start();
    const client = await harness.connect();
    await client.request("x".repeat(4000), {});
    const [warning] = loggedAt(harness, WARN_LEVEL);
    expect(warning).toMatchObject({ event: "x".repeat(64) });
  });

  it("closes a socket that keeps sending refused messages", async () => {
    const harness = await start();
    const client = await harness.connect();
    for (let message = 0; message <= REFUSAL_LIMIT; message += 1) {
      harness.clock.advanceBy(100);
      client.send("session:destroy", message);
    }
    expect(await client.closed()).toBe("io server disconnect");
  });
});

describe("socket gateway: time", () => {
  it("answers time:sync with the client's timestamp and the session time", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const client = await harness.joinDevice(session);
    harness.clock.advanceBy(1234);
    const ack = TimeSyncResultSchema.parse(await client.request("time:sync", { clientSentAt: 77 }));
    expect(ack).toEqual({ ok: true, clientSentAt: 77, sessionTimeMs: 1234 });
  });

  it("counts the session time from the first join, for every socket of the session", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const first = await harness.joinDevice(session);
    harness.clock.advanceBy(5000);
    const second = await harness.connect();
    const result = await second.join(deviceJoin(session, FIRST_CLIENT_ID));
    expect(result).toMatchObject({ ok: true, sessionTimeMs: 5000 });
    const ack = TimeSyncResultSchema.parse(await first.request("time:sync", { clientSentAt: 1 }));
    expect(ack).toMatchObject({ ok: true, sessionTimeMs: 5000 });
  });

  it("rounds the session time down to whole milliseconds", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const client = await harness.joinDevice(session);
    harness.clock.advanceBy(10.9);
    const ack = TimeSyncResultSchema.parse(await client.request("time:sync", { clientSentAt: 1 }));
    expect(ack).toMatchObject({ sessionTimeMs: 10 });
  });

  it("refuses time:sync before a join and an invalid request", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const client = await harness.connect();
    expect(await client.request("time:sync", { clientSentAt: 1 })).toMatchObject({
      ok: false,
      error: "unauthorized",
    });
    await client.join(deviceJoin(session, FIRST_CLIENT_ID));
    expect(await client.request("time:sync", { clientSentAt: "now" })).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
  });

  it("logs the refused message at warn without the payload and never crashes", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const client = await harness.joinDevice(session);
    await client.request("time:sync", { clientSentAt: "secret-value" });
    const [warning] = loggedAt(harness, WARN_LEVEL);
    expect(warning).toMatchObject({
      msg: "socket message rejected",
      event: "time:sync",
      error: "invalidPayload",
      role: "device",
      sessionId: session.sessionId,
      fields: ["clientSentAt"],
    });
    expect(JSON.stringify(warning)).not.toContain("secret-value");
    expect(loggedAt(harness, ERROR_LEVEL)).toHaveLength(0);
    expect(client.socket.connected).toBe(true);
  });
});

describe("socket gateway: shutdown", () => {
  it("closes the connections when the application closes", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const client = await harness.joinDevice(session);
    await harness.app.close();
    expect((await client.closed()).length).toBeGreaterThan(0);
    harness.storage.close();
    OPEN.splice(OPEN.indexOf(harness), 1);
  });

  it("closes only the transport, so a client treats a restart as a lost connection", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const device = await harness.joinDevice(session);
    const instructor = await harness.joinInstructor(session);
    await harness.app.close();
    // Socket.IO clients reconnect after "transport close"; "io server disconnect" would end them.
    expect(await device.closed()).toBe("transport close");
    expect(await instructor.closed()).toBe("transport close");
    harness.storage.close();
    OPEN.splice(OPEN.indexOf(harness), 1);
  });
});
