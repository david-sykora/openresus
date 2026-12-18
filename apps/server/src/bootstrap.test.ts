import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { io } from "socket.io-client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { createFakeClock, createFakeWallClock, createSeededRng } from "@openresus/kernel";
import type { FakeClock, Rng } from "@openresus/kernel";
import {
  CreateSessionResponseSchema,
  HealthResponseSchema,
  SOCKET_EVENTS,
  PROTOCOL_VERSION,
  SessionPublicInfoSchema,
} from "@openresus/protocol";

import { bootstrap } from "./bootstrap.js";
import { createSequenceRandom } from "./domain/sessions/sequence-random.test-support.js";
import { FIXTURE_DEVICE_ID } from "./fixture-device-id.test-support.js";
import { TEST_START_ISO } from "./storage/fixtures.test-support.js";

import type { BootstrapContext } from "./bootstrap.js";
import type { RunningServer, ShutdownSignal } from "./http/lifecycle.js";

const SeedRowSchema = z.object({ seed: z.number() });

const TEMP_DIRECTORIES: string[] = [];
/**
 * The session of the test runs a patient that ticks at 4 Hz: advancing the fake clock by
 * 12 hours runs about 175 000 ticks, which takes several seconds on a loaded machine.
 */
const LONG_SIMULATION_TIMEOUT_MS = 30_000;

const HOUR_MS = 60 * 60 * 1000;

const VALID_ENV = {
  PORT: "0",
  HOST: "127.0.0.1",
  OPENRESUS_DB_PATH: ":memory:",
  PUBLIC_ORIGIN: "http://localhost:5173",
  LOG_LEVEL: "silent",
};

interface Harness {
  readonly context: BootstrapContext;
  readonly clock: FakeClock;
  readonly errors: readonly string[];
  readonly emit: (signal: ShutdownSignal) => void;
}

function buildHarness(env: BootstrapContext["env"]): Harness {
  const errors: string[] = [];
  const listeners = new Map<ShutdownSignal, () => void>();
  const clock = createFakeClock();
  return {
    clock,
    errors,
    emit: (signal: ShutdownSignal): void => {
      listeners.get(signal)?.();
    },
    context: {
      env,
      clock,
      wallClock: createFakeWallClock(clock, Date.parse(TEST_START_ISO)),
      secureRandom: createSequenceRandom(),
      rngSeed: 7,
      signals: {
        once: (signal: ShutdownSignal, listener: () => void): void => {
          listeners.set(signal, listener);
        },
      },
      writeError: (text: string): void => {
        errors.push(text);
      },
    },
  };
}

/** Seed of the random source that gives the first draw again and again. */
const FIRST_DRAW_SEED = 99;
const MAX_SEED = 0xff_ff_ff_ff;

/** A random source whose every call is the first call of the same seeded stream. */
function createFirstDrawRng(): Rng {
  const fresh = (): Rng => createSeededRng(FIRST_DRAW_SEED);
  return {
    next: (): number => fresh().next(),
    int: (minInclusive: number, maxInclusive: number): number =>
      fresh().int(minInclusive, maxInclusive),
    float: (min: number, max: number): number => fresh().float(min, max),
    pick: <TItem>(items: readonly TItem[]): TItem => fresh().pick(items),
    chance: (probability: number): boolean => fresh().chance(probability),
    fork: (label: string): Rng => fresh().fork(label),
  };
}

async function createSessions(base: string, count: number): Promise<void> {
  for (let created = 0; created < count; created += 1) {
    const response = await fetch(`${base}/api/sessions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ allowedDevices: [FIXTURE_DEVICE_ID] }),
    });
    expect(response.status).toBe(201);
  }
}

/** The seeds of the stored sessions in the order they were created. */
function storedSeeds(path: string): readonly number[] {
  const database = new DatabaseSync(path, { readOnly: true });
  const rows = database.prepare("SELECT seed FROM sessions ORDER BY created_at, rowid").all();
  database.close();
  return rows.map((row) => SeedRowSchema.parse(row).seed);
}

function temporaryDatabasePath(): string {
  const directory = mkdtempSync(join(tmpdir(), "openresus-bootstrap-"));
  TEMP_DIRECTORIES.push(directory);
  return join(directory, "test.sqlite");
}

function baseUrlOf(running: RunningServer | undefined): string {
  return `http://127.0.0.1:${String(running?.app.addresses()[0]?.port)}`;
}

afterEach(() => {
  for (const directory of TEMP_DIRECTORIES.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("bootstrap", () => {
  it("loads the configuration, starts listening and stops on a signal", async () => {
    const harness = buildHarness(VALID_ENV);
    const running = await bootstrap(harness.context);
    expect(running).toBeDefined();
    const address = running?.app.addresses()[0];
    const response = await fetch(`http://127.0.0.1:${String(address?.port)}/api/health`);
    expect(HealthResponseSchema.parse(await response.json())).toEqual({
      status: "ok",
      protocolVersion: PROTOCOL_VERSION,
      uptimeMs: 0,
    });
    harness.emit("SIGTERM");
    expect(await running?.stopped).toBe(0);
    expect(harness.errors).toEqual([]);
  });

  it("reports every configuration problem and does not start", async () => {
    const harness = buildHarness({ PORT: "abc", LOG_LEVEL: "loud" });
    expect(await bootstrap(harness.context)).toBeUndefined();
    expect(harness.errors).toHaveLength(1);
    expect(harness.errors[0]).toContain("PORT:");
    expect(harness.errors[0]).toContain("OPENRESUS_DB_PATH:");
    expect(harness.errors[0]).toContain("PUBLIC_ORIGIN:");
    expect(harness.errors[0]).toContain("LOG_LEVEL:");
  });

  it("reports a port that is already in use and does not start", async () => {
    const first = buildHarness(VALID_ENV);
    const running = await bootstrap(first.context);
    const port = String(running?.app.addresses()[0]?.port);
    const second = buildHarness({ ...VALID_ENV, PORT: port });
    expect(await bootstrap(second.context)).toBeUndefined();
    expect(second.errors).toEqual([expect.stringContaining("Could not start the server")]);
    first.emit("SIGINT");
    expect(await running?.stopped).toBe(0);
  });

  it("opens the database from OPENRESUS_DB_PATH and migrates it", async () => {
    const path = temporaryDatabasePath();
    const harness = buildHarness({ ...VALID_ENV, OPENRESUS_DB_PATH: path });
    const running = await bootstrap(harness.context);
    expect(existsSync(path)).toBe(true);
    harness.emit("SIGTERM");
    expect(await running?.stopped).toBe(0);
    const database = new DatabaseSync(path, { readOnly: true });
    const versions = database.prepare("SELECT version FROM schema_version").all();
    database.close();
    expect(versions.length).toBeGreaterThan(0);
  });

  it("serves the session routes from the opened storage", async () => {
    const harness = buildHarness(VALID_ENV);
    const running = await bootstrap(harness.context);
    const base = baseUrlOf(running);
    const created = CreateSessionResponseSchema.parse(
      await (
        await fetch(`${base}/api/sessions`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ allowedDevices: [FIXTURE_DEVICE_ID] }),
        })
      ).json(),
    );
    const lookup = await fetch(`${base}/api/sessions/${created.sessionCode}/public`);
    expect(lookup.status).toBe(200);
    expect(SessionPublicInfoSchema.parse(await lookup.json())).toEqual({
      allowedDevices: [FIXTURE_DEVICE_ID],
      status: "idle",
      lockedDevices: [],
    });
    harness.emit("SIGINT");
    expect(await running?.stopped).toBe(0);
  });

  it("ends idle sessions on the injected clock while the server runs", async () => {
    const harness = buildHarness(VALID_ENV);
    const running = await bootstrap(harness.context);
    const base = baseUrlOf(running);
    const created = CreateSessionResponseSchema.parse(
      await (
        await fetch(`${base}/api/sessions`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ allowedDevices: [FIXTURE_DEVICE_ID] }),
        })
      ).json(),
    );
    harness.clock.advanceBy(12 * HOUR_MS + 10 * 60 * 1000);
    const lookup = await fetch(`${base}/api/sessions/${created.sessionCode}/public`);
    expect(lookup.status).toBe(404);
    harness.emit("SIGTERM");
    expect(await running?.stopped).toBe(0);
  });

  it(
    "disconnects the sockets of a session that the expiry job ends",
    async () => {
      const harness = buildHarness(VALID_ENV);
      const running = await bootstrap(harness.context);
      const base = baseUrlOf(running);
      const created = CreateSessionResponseSchema.parse(
        await (
          await fetch(`${base}/api/sessions`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ allowedDevices: [FIXTURE_DEVICE_ID] }),
          })
        ).json(),
      );
      const socket = io(`${base}/session`, { transports: ["websocket"], reconnection: false });
      const closed = new Promise<string>((resolve) => {
        socket.on("disconnect", resolve);
      });
      const ack = await new Promise<unknown>((resolve) => {
        socket.emit(
          "session:join",
          {
            protocolVersion: PROTOCOL_VERSION,
            role: "instructor",
            sessionId: created.sessionId,
            instructorToken: created.instructorToken,
          },
          resolve,
        );
      });
      expect(SOCKET_EVENTS.clientToServer["session:join"].ack.parse(ack)).toMatchObject({
        ok: true,
      });
      harness.clock.advanceBy(12 * HOUR_MS + 10 * 60 * 1000);
      expect(await closed).toBe("io server disconnect");
      harness.emit("SIGTERM");
      expect(await running?.stopped).toBe(0);
    },
    LONG_SIMULATION_TIMEOUT_MS,
  );

  it("gives every session the seed of the injected random source", async () => {
    const path = temporaryDatabasePath();
    const harness = buildHarness({ ...VALID_ENV, OPENRESUS_DB_PATH: path });
    // Every draw is the first draw of the stream: the seed does not depend on earlier sessions.
    const firstDraw = createSeededRng(FIRST_DRAW_SEED).int(0, MAX_SEED);
    const running = await bootstrap({ ...harness.context, rng: createFirstDrawRng() });
    await createSessions(baseUrlOf(running), 3);
    harness.emit("SIGTERM");
    expect(await running?.stopped).toBe(0);
    expect(storedSeeds(path)).toEqual([firstDraw, firstDraw, firstDraw]);
  });

  it("draws the session seeds from the stream of rngSeed without an injected source", async () => {
    const path = temporaryDatabasePath();
    const harness = buildHarness({ ...VALID_ENV, OPENRESUS_DB_PATH: path });
    const running = await bootstrap(harness.context);
    await createSessions(baseUrlOf(running), 3);
    harness.emit("SIGTERM");
    expect(await running?.stopped).toBe(0);
    const stream = createSeededRng(harness.context.rngSeed);
    expect(storedSeeds(path)).toEqual([
      stream.int(0, MAX_SEED),
      stream.int(0, MAX_SEED),
      stream.int(0, MAX_SEED),
    ]);
  });

  it("stops the expiry timer and closes the database on shutdown", async () => {
    const path = temporaryDatabasePath();
    const harness = buildHarness({ ...VALID_ENV, OPENRESUS_DB_PATH: path });
    const running = await bootstrap(harness.context);
    // The expiry timer; a session's tick timer exists only while the session has a runtime.
    expect(harness.clock.pendingTimerCount()).toBe(1);
    expect(existsSync(`${path}-wal`)).toBe(true);
    harness.emit("SIGTERM");
    expect(await running?.stopped).toBe(0);
    expect(harness.clock.pendingTimerCount()).toBe(0);
    expect(existsSync(`${path}-wal`)).toBe(false);
  });

  it("releases the timer when the port is in use", async () => {
    const first = buildHarness(VALID_ENV);
    const running = await bootstrap(first.context);
    const second = buildHarness({ ...VALID_ENV, PORT: String(running?.app.addresses()[0]?.port) });
    expect(await bootstrap(second.context)).toBeUndefined();
    expect(second.clock.pendingTimerCount()).toBe(0);
    first.emit("SIGTERM");
    expect(await running?.stopped).toBe(0);
  });

  it("refuses a database that a newer server migrated, and does not start", async () => {
    const path = temporaryDatabasePath();
    const first = buildHarness({ ...VALID_ENV, OPENRESUS_DB_PATH: path });
    const running = await bootstrap(first.context);
    first.emit("SIGTERM");
    await running?.stopped;
    const database = new DatabaseSync(path);
    database
      .prepare("INSERT INTO schema_version (version, name, applied_at) VALUES (?, ?, ?)")
      .run(9999, "from_the_future", TEST_START_ISO);
    database.close();
    const second = buildHarness({ ...VALID_ENV, OPENRESUS_DB_PATH: path });
    expect(await bootstrap(second.context)).toBeUndefined();
    expect(second.errors).toEqual([expect.stringContaining("Could not start the server")]);
    expect(second.clock.pendingTimerCount()).toBe(0);
  });

  it("reports a database path that cannot be opened and does not start", async () => {
    const missing = join(temporaryDatabasePath(), "no", "such", "folder.sqlite");
    const harness = buildHarness({ ...VALID_ENV, OPENRESUS_DB_PATH: missing });
    expect(await bootstrap(harness.context)).toBeUndefined();
    expect(harness.errors).toEqual([expect.stringContaining("Could not start the server")]);
  });
});
