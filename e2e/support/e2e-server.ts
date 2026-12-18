/**
 * The session server of the end-to-end setup: the real server code, started
 * with a temporary SQLite file, a fake clock, a fixed session seed and a clock control.
 *
 * Every Playwright worker starts one (`fixtures/worker-environment.ts`), so the listeners use
 * ports the operating system assigns and the process reports them in one ready line on its
 * standard output. It ends with the process that started it (`parent-guard.ts`).
 *
 * Why not `apps/server/src/main.ts`: it fixes the system clock and a random
 * seed, so session time and the breath schedule of the patient would differ in
 * every run and no screenshot could be compared. The seed of every session is
 * the same (`first-draw-rng.ts`), so a test does not depend on the tests
 * before it. Here session time starts at 0
 * with the first join of a session and moves only when a test moves the clock
 * (`clock-control.ts`), which makes the waveforms reproducible. Everything else
 * is the production wiring (`bootstrap`).
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";

import { createFakeClock, createFakeWallClock } from "@openresus/kernel";

import { bootstrap } from "../../apps/server/src/bootstrap.js";
import {
  E2eConfigError,
  formatReadyLine,
  parseServerOptions,
} from "../../tools/e2e-config/src/index.js";
import { startClockControl } from "./clock-control.js";
import { createFirstDrawRng } from "./first-draw-rng.js";
import { fixedSecureRandom } from "./fixed-secure-random.js";
import { stopWhenParentIsGone } from "./parent-guard.js";

import type { ServerOptions } from "../../tools/e2e-config/src/index.js";
import type { AddressInfo } from "node:net";

/** Start of the monotonic fake clock, in milliseconds. */
const CLOCK_START_MS = 1_000;

/** Start of the fake wall clock: 2026-01-01T00:00:00Z. */
const WALL_START_EPOCH_MS = Date.UTC(2026, 0, 1);

/**
 * Seed of the server's random source. Every session gets the first draw of this stream (see
 * `first-draw-rng.ts`), so the seed of a session, which fixes the beats, the noise and the breath
 * schedule of its patient, does not depend on how many sessions were created before it.
 */
const RNG_SEED = 20_260_101;

/** Sessions one address may create per hour: every test creates one. */
const MAX_SESSIONS_PER_HOUR = "1000";

/**
 * The analytics variables a journey may hand to the session server, as `E2E_` names, so that the
 * variables of the machine that runs the tests never reach it. A journey that wants analytics
 * on sets them through the worker environment (`fixtures/worker-environment.ts`).
 */
const ANALYTICS_VARIABLES = [
  "ANALYTICS_SCRIPT_URL",
  "ANALYTICS_WEBSITE_ID",
  "ANALYTICS_RECORDER_URL",
] as const;

/** The analytics variables the journey set, under their server names; none when analytics is off. */
function analyticsEnvironment(): Readonly<Record<string, string>> {
  const entries: (readonly [string, string])[] = [];
  for (const name of ANALYTICS_VARIABLES) {
    const value = process.env[`E2E_${name}`];
    if (value !== undefined) {
      entries.push([name, value]);
    }
  }
  return Object.fromEntries(entries);
}

/** Exit code when the options are invalid. */
const EXIT_INVALID_OPTIONS = 2;

function writeError(text: string): void {
  process.stderr.write(`${text}\n`);
}

/** Port a listening server is bound to. */
function boundPort(address: AddressInfo | string | null): number {
  if (address === null || typeof address === "string") {
    throw new Error("The session server is not listening on a TCP port.");
  }
  return address.port;
}

async function run(options: ServerOptions): Promise<number> {
  const clock = createFakeClock(CLOCK_START_MS);
  const wallClock = createFakeWallClock(clock, WALL_START_EPOCH_MS);
  const dataDirectory = await mkdtemp(join(tmpdir(), "openresus-e2e-"));
  const databasePath = join(dataDirectory, "e2e.sqlite");
  try {
    const control = await startClockControl({
      clock,
      host: options.host,
      port: options.controlPort,
      databasePath,
    });
    try {
      const running = await bootstrap({
        env: {
          PORT: String(options.apiPort),
          HOST: options.host,
          OPENRESUS_DB_PATH: databasePath,
          PUBLIC_ORIGIN: options.publicOrigin,
          LOG_LEVEL: "warn",
          MAX_SESSIONS_PER_IP_PER_HOUR: MAX_SESSIONS_PER_HOUR,
          ...analyticsEnvironment(),
        },
        clock,
        wallClock,
        secureRandom: fixedSecureRandom,
        rngSeed: RNG_SEED,
        rng: createFirstDrawRng(RNG_SEED),
        signals: process,
        writeError,
      });
      if (running === undefined) {
        return 1;
      }
      process.stdout.write(
        formatReadyLine({
          event: "e2e-server-ready",
          apiPort: boundPort(running.app.server.address()),
          controlPort: control.port,
        }),
      );
      return await running.stopped;
    } finally {
      await control.stop();
    }
  } finally {
    await rm(dataDirectory, { recursive: true, force: true });
  }
}

try {
  const options = parseServerOptions(process.env);
  stopWhenParentIsGone();
  process.exitCode = await run(options);
} catch (error: unknown) {
  // Invalid options or a failed start: say why on the error output; the fixture reports it with the test run.
  if (error instanceof E2eConfigError) {
    writeError(error.message);
    process.exitCode = EXIT_INVALID_OPTIONS;
  } else {
    throw error;
  }
}
