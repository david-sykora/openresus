import { createFakeClock, createFakeWallClock, createSeededRng } from "@openresus/kernel";
import type { FakeClock, WallClock } from "@openresus/kernel";

import { createSequenceRandom } from "../domain/sessions/sequence-random.test-support.js";
import { createSessionEndFeed } from "../domain/sessions/session-end-feed.js";
import { createRecordingLogger, TEST_START_ISO } from "../storage/fixtures.test-support.js";
import { IN_MEMORY_PATH, openStorage } from "../storage/index.js";
import { createServer } from "./create-server.js";
import { createLogger } from "./logger.js";

import type { LogLevel, ServerConfig } from "../config/config.js";
import type { SecureRandom } from "../domain/sessions/secure-random.js";
import type { SessionEndFeed } from "../domain/sessions/session-end-feed.js";
import type { Storage } from "../storage/index.js";
import type { ServerInstance } from "./server-types.js";

/** Origin the test servers accept for CORS. */
export const TEST_PUBLIC_ORIGIN = "http://localhost:5173";

/**
 * A wall clock that follows a fake clock and starts at `2026-10-11T16:14:00.000Z`
 * (or at `startEpochMs`), tests only.
 *
 * @param clock - Fake clock that moves the wall clock.
 * @param startEpochMs - Wall clock time now; defaults to the test start time.
 * @returns The wall clock.
 */
export function createMemoryWallClock(
  clock: FakeClock,
  startEpochMs: number = Date.parse(TEST_START_ISO),
): WallClock {
  return createFakeWallClock(clock, startEpochMs);
}

/**
 * Opens a migrated in-memory database whose wall clock follows a fake clock
 * and starts at `2026-10-11T16:14:00.000Z` (tests only).
 *
 * @param clock - Fake clock that moves the wall clock.
 * @returns The open storage; the caller closes it.
 */
export function openMemoryStorage(clock: FakeClock): Storage {
  return openStorage({
    databasePath: IN_MEMORY_PATH,
    wallClock: createMemoryWallClock(clock),
    logger: createRecordingLogger(),
  });
}

/** What {@link createTestServer} can change. */
export interface TestServerOptions {
  /** Secure random source; defaults to a deterministic sequence. */
  readonly secureRandom?: SecureRandom;
  /** Log level; defaults to `info`. */
  readonly logLevel?: LogLevel;
  /**
   * An open database to use instead of a new one, to simulate a restart: the
   * server does not close it, the caller does.
   */
  readonly storage?: Storage;
  /** Wall clock time the server starts at, in epoch milliseconds; defaults to the test start time. */
  readonly wallClockStartMs?: number;
  /** Configuration values to change; the rest are the test defaults. */
  readonly config?: Partial<ServerConfig>;
}

/** A complete server on an in-memory database with fake time (tests only). */
export interface TestServer {
  /** The application; tests use `inject`. */
  readonly app: ServerInstance;
  /** The fake clock behind the server and the database's wall clock. */
  readonly clock: FakeClock;
  /** The wall clock the server's socket gateway reads. */
  readonly wallClock: WallClock;
  /** The open database. */
  readonly storage: Storage;
  /** The feed the socket gateway listens to; tests publish ended sessions here. */
  readonly sessionEnds: SessionEndFeed;
  /** Every log line written so far. */
  readonly logLines: () => readonly string[];
  /** Closes the application and the database. */
  readonly close: () => Promise<void>;
}

/**
 * Builds a server with an in-memory database, a fake clock and a logger that
 * writes to memory.
 *
 * @param options - Optional random source and log level.
 * @returns The server and what tests need to inspect it.
 */
export function createTestServer(options: TestServerOptions = {}): TestServer {
  const lines: string[] = [];
  const clock = createFakeClock(0);
  const storage = options.storage ?? openMemoryStorage(clock);
  const wallClock = createMemoryWallClock(clock, options.wallClockStartMs);
  const sessionEnds = createSessionEndFeed(() => undefined);
  const logLevel = options.logLevel ?? "info";
  const app = createServer({
    config: {
      port: 0,
      host: "127.0.0.1",
      dbPath: IN_MEMORY_PATH,
      publicOrigins: [TEST_PUBLIC_ORIGIN],
      logLevel,
      sessionRetentionDays: 30,
      maxSessionsPerIpPerHour: 20,
      maxDevicesPerSession: 8,
      maxInstructorsPerSession: 4,
      trustProxy: false,
      ...options.config,
    },
    clock,
    wallClock,
    rng: createSeededRng(1),
    secureRandom: options.secureRandom ?? createSequenceRandom(),
    storage,
    sessionEnds,
    logger: createLogger({
      level: logLevel,
      destination: {
        write: (line: string): void => {
          lines.push(line);
        },
      },
    }),
  });
  return {
    app,
    clock,
    wallClock,
    storage,
    sessionEnds,
    logLines: () => lines,
    close: async (): Promise<void> => {
      await app.close();
      if (options.storage === undefined) {
        storage.close();
      }
    },
  };
}
