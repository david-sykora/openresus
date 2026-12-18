import { createSeededRng } from "@openresus/kernel";
import type { Clock, Rng, WallClock } from "@openresus/kernel";

import { ConfigError } from "./config/config-error.js";
import { loadConfig } from "./config/config.js";
import { startExpiryScheduler } from "./domain/sessions/expiry-scheduler.js";
import { createSessionEndFeed } from "./domain/sessions/session-end-feed.js";
import { createServer } from "./http/create-server.js";
import { runServer } from "./http/lifecycle.js";
import { createLogger } from "./http/logger.js";
import { openStorage } from "./storage/index.js";

import type { EnvironmentVariables, ServerConfig } from "./config/config.js";
import type { SecureRandom } from "./domain/sessions/secure-random.js";
import type { RunningServer, SignalSource } from "./http/lifecycle.js";
import type { ServerInstance } from "./http/server-types.js";
import type { Logger } from "pino";

/** Everything the process edge provides to {@link bootstrap}. */
export interface BootstrapContext {
  /** Environment variables, normally `process.env`. */
  readonly env: EnvironmentVariables;
  /** Real clock at run time. */
  readonly clock: Clock;
  /** Real wall clock at run time (timestamps of stored records, expiry cutoffs). */
  readonly wallClock: WallClock;
  /** Secure random source (session codes, instructor tokens, ids). */
  readonly secureRandom: SecureRandom;
  /** Seed of the server's random source, drawn from `crypto` at run time. */
  readonly rngSeed: number;
  /**
   * Source of the session seeds. Without it the server draws them from a stream seeded with
   * `rngSeed`, so a session's seed depends on how many sessions the process created before it.
   * A test setup that needs a seed that does not depend on that provides its own source.
   */
  readonly rng?: Rng;
  /** Source of `SIGINT` and `SIGTERM`, normally `process`. */
  readonly signals: SignalSource;
  /** Writes a line of text to the error output. */
  readonly writeError: (text: string) => void;
}

async function startApplication(
  context: BootstrapContext,
  config: ServerConfig,
  logger: Logger,
): Promise<RunningServer> {
  const storage = openStorage({
    databasePath: config.dbPath,
    wallClock: context.wallClock,
    logger,
  });
  const sessionEnds = createSessionEndFeed((error: unknown): void => {
    // A listener of the feed failed; the expiry run goes on, the failure is logged.
    logger.error({ err: error }, "handling an ended session failed");
  });
  const scheduler = startExpiryScheduler({
    clock: context.clock,
    wallClock: context.wallClock,
    sessions: storage.sessions,
    retentionDays: config.sessionRetentionDays,
    logger,
    onSessionEnded: (sessionId): void => {
      sessionEnds.publish(sessionId);
    },
  });
  const release = (): void => {
    scheduler.stop();
    storage.close();
  };
  try {
    const app = createServer({
      config,
      clock: context.clock,
      wallClock: context.wallClock,
      rng: context.rng ?? createSeededRng(context.rngSeed),
      secureRandom: context.secureRandom,
      storage,
      sessionEnds,
      logger,
    });
    const running = await listen(context, config, app);
    return { app: running.app, stopped: running.stopped.finally(release) };
  } catch (error: unknown) {
    // The server did not start: release the database and the timer, then report the failure.
    release();
    throw error;
  }
}

async function listen(
  context: BootstrapContext,
  config: ServerConfig,
  app: ServerInstance,
): Promise<RunningServer> {
  try {
    return await runServer({
      app,
      host: config.host,
      port: config.port,
      clock: context.clock,
      signals: context.signals,
    });
  } catch (error: unknown) {
    // Not listening (for example the port is in use): close the application so the gateway's
    // timer stops, then report.
    await app.close();
    throw error;
  }
}

/**
 * Loads the configuration, opens the database, builds the server, starts the
 * session expiry timer and starts listening. On shutdown (after `stopped`
 * settles) the timer is stopped and the database is closed.
 *
 * Problems that prevent the start (invalid configuration, a database that
 * cannot be opened or is newer than this server, port in use) are written with
 * `writeError` instead of thrown, so the caller only decides the exit code.
 *
 * @param context - Environment, clocks, random sources, signals and error output.
 * @returns The running server, or `undefined` when it could not start.
 */
export async function bootstrap(context: BootstrapContext): Promise<RunningServer | undefined> {
  try {
    const config = loadConfig(context.env);
    const logger = createLogger({ level: config.logLevel });
    return await startApplication(context, config, logger);
  } catch (error: unknown) {
    // Start-up failures are reported on the error output; the caller exits non-zero.
    if (error instanceof ConfigError) {
      context.writeError(error.message);
      return undefined;
    }
    if (error instanceof Error) {
      context.writeError(`Could not start the server: ${error.message}`);
      return undefined;
    }
    throw error;
  }
}
