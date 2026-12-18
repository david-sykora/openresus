import { describe, expect, it } from "vitest";

import { createFakeClock, createSeededRng } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";
import { HealthResponseSchema } from "@openresus/protocol";

import { createSequenceRandom } from "../domain/sessions/sequence-random.test-support.js";
import { createSessionEndFeed } from "../domain/sessions/session-end-feed.js";
import { createServer } from "./create-server.js";
import { createMemoryWallClock, openMemoryStorage } from "./fixtures.test-support.js";
import {
  EXIT_FAILURE,
  EXIT_OK,
  runServer,
  SHUTDOWN_SIGNALS,
  SHUTDOWN_TIMEOUT_MS,
} from "./lifecycle.js";
import { createLogger } from "./logger.js";

import type { RunningServer, ShutdownSignal, SignalSource } from "./lifecycle.js";
import type { ServerInstance } from "./server-types.js";

const LOOPBACK = "127.0.0.1";

interface Deferred {
  readonly promise: Promise<void>;
  readonly resolve: () => void;
}

function createDeferred(): Deferred {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** Signal source that the test fires by hand. */
class ManualSignals implements SignalSource {
  private readonly listeners = new Map<ShutdownSignal, () => void>();

  once(signal: ShutdownSignal, listener: () => void): void {
    this.listeners.set(signal, listener);
  }

  emit(signal: ShutdownSignal): void {
    const listener = this.listeners.get(signal);
    this.listeners.delete(signal);
    listener?.();
  }

  registered(): readonly ShutdownSignal[] {
    return [...this.listeners.keys()];
  }
}

interface Harness {
  readonly app: ServerInstance;
  readonly clock: FakeClock;
  readonly signals: ManualSignals;
  readonly logLines: () => readonly string[];
}

function buildHarness(): Harness {
  const lines: string[] = [];
  const clock = createFakeClock();
  // The application has its own clock, so `clock` only holds the shutdown timer these tests count
  // (the gateway's snapshot timer runs on the application's clock).
  const appClock = createFakeClock();
  const app = createServer({
    config: {
      port: 0,
      host: LOOPBACK,
      dbPath: ":memory:",
      publicOrigins: ["http://localhost:5173"],
      logLevel: "info",
      sessionRetentionDays: 30,
      maxSessionsPerIpPerHour: 20,
      maxDevicesPerSession: 8,
      maxInstructorsPerSession: 4,
      trustProxy: false,
    },
    clock: appClock,
    wallClock: createMemoryWallClock(appClock),
    rng: createSeededRng(1),
    secureRandom: createSequenceRandom(),
    storage: openMemoryStorage(appClock),
    sessionEnds: createSessionEndFeed(() => undefined),
    logger: createLogger({
      level: "info",
      destination: {
        write: (line: string): void => {
          lines.push(line);
        },
      },
    }),
  });
  return { app, clock, signals: new ManualSignals(), logLines: () => lines };
}

async function start(harness: Harness, port = 0): Promise<RunningServer> {
  return runServer({
    app: harness.app,
    host: LOOPBACK,
    port,
    clock: harness.clock,
    signals: harness.signals,
  });
}

function urlOf(running: RunningServer, path: string): string {
  const address = running.app.addresses()[0];
  if (address === undefined) {
    throw new Error("the server is not listening");
  }
  return `http://${address.address}:${String(address.port)}${path}`;
}

async function stillPending(promise: Promise<number>): Promise<boolean> {
  const sentinel = Symbol("pending");
  return (await Promise.race([promise, Promise.resolve(sentinel)])) === sentinel;
}

describe("runServer", () => {
  it("listens on the configured address and serves requests", async () => {
    const harness = buildHarness();
    const running = await start(harness);
    const response = await fetch(urlOf(running, "/api/health"));
    expect(response.status).toBe(200);
    expect(HealthResponseSchema.parse(await response.json()).status).toBe("ok");
    harness.signals.emit("SIGTERM");
    expect(await running.stopped).toBe(EXIT_OK);
  });

  it("listens for SIGINT and SIGTERM", async () => {
    const harness = buildHarness();
    const running = await start(harness);
    expect(harness.signals.registered()).toEqual([...SHUTDOWN_SIGNALS]);
    harness.signals.emit("SIGINT");
    expect(await running.stopped).toBe(EXIT_OK);
  });

  it.each(["SIGINT", "SIGTERM"] as const)("closes the server on %s", async (signal) => {
    const harness = buildHarness();
    const running = await start(harness);
    const url = urlOf(running, "/api/health");
    expect(await stillPending(running.stopped)).toBe(true);
    harness.signals.emit(signal);
    expect(await running.stopped).toBe(EXIT_OK);
    await expect(fetch(url)).rejects.toThrow();
    expect(harness.clock.pendingTimerCount()).toBe(0);
  });

  it("lets an in-flight request finish before closing", async () => {
    const harness = buildHarness();
    const started = createDeferred();
    const release = createDeferred();
    harness.app.get("/test/slow", async () => {
      started.resolve();
      await release.promise;
      return { done: true };
    });
    const running = await start(harness);
    const pending = fetch(urlOf(running, "/test/slow"));
    await started.promise;

    harness.signals.emit("SIGTERM");
    expect(await stillPending(running.stopped)).toBe(true);
    expect(harness.clock.pendingTimerCount()).toBe(1);

    release.resolve();
    const response = await pending;
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ done: true });
    expect(await running.stopped).toBe(EXIT_OK);
    expect(harness.clock.pendingTimerCount()).toBe(0);
  });

  it("cuts off requests that are still running after 10 seconds", async () => {
    const harness = buildHarness();
    const started = createDeferred();
    harness.app.get("/test/hang", async () => {
      started.resolve();
      await new Promise<never>(() => undefined);
    });
    const running = await start(harness);
    const pending = fetch(urlOf(running, "/test/hang")).then(
      () => "answered",
      () => "cut off",
    );
    await started.promise;

    harness.signals.emit("SIGTERM");
    harness.clock.advanceBy(SHUTDOWN_TIMEOUT_MS - 1);
    expect(await stillPending(running.stopped)).toBe(true);
    harness.clock.advanceBy(1);
    expect(await running.stopped).toBe(EXIT_FAILURE);
    expect(await pending).toBe("cut off");
    expect(harness.logLines().join("\n")).toContain("shutdown timed out");
  });

  it("handles only the first signal", async () => {
    const harness = buildHarness();
    const running = await start(harness);
    harness.signals.emit("SIGTERM");
    harness.signals.emit("SIGINT");
    expect(await running.stopped).toBe(EXIT_OK);
    const received = harness.logLines().filter((line) => line.includes("shutdown signal received"));
    expect(received).toHaveLength(1);
  });

  it("exits with a failure code when closing the server fails", async () => {
    const harness = buildHarness();
    harness.app.addHook("onClose", () => Promise.reject(new Error("cannot release a resource")));
    const running = await start(harness);
    harness.signals.emit("SIGTERM");
    expect(await running.stopped).toBe(EXIT_FAILURE);
    expect(harness.logLines().join("\n")).toContain("closing the server failed");
  });

  it("rejects when the port is already in use", async () => {
    const first = buildHarness();
    const running = await start(first);
    const address = running.app.addresses()[0];
    expect(address).toBeDefined();
    const second = buildHarness();
    await expect(start(second, address?.port ?? 0)).rejects.toThrow(/EADDRINUSE/);
    first.signals.emit("SIGTERM");
    expect(await running.stopped).toBe(EXIT_OK);
    await second.app.close();
  });
});
