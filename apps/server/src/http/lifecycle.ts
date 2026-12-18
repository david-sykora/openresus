import type { Clock, TimerHandle } from "@openresus/kernel";

import type { ServerInstance } from "./server-types.js";

/** Longest time a graceful shutdown waits for in-flight requests: 10 s. */
export const SHUTDOWN_TIMEOUT_MS = 10_000;

/** Process signals that start a graceful shutdown. */
export const SHUTDOWN_SIGNALS = ["SIGINT", "SIGTERM"] as const;

/** One of the signals in {@link SHUTDOWN_SIGNALS}. */
export type ShutdownSignal = (typeof SHUTDOWN_SIGNALS)[number];

/** Exit code after a clean shutdown. */
export const EXIT_OK = 0;

/** Exit code when shutdown failed or had to cut requests off. */
export const EXIT_FAILURE = 1;

/** Where shutdown signals come from; `process` satisfies it. */
export interface SignalSource {
  /** Calls `listener` the first time `signal` arrives. */
  once(signal: ShutdownSignal, listener: () => void): unknown;
}

/** Inputs of {@link runServer}. */
export interface RunServerOptions {
  /** Application to start. */
  readonly app: ServerInstance;
  /** Interface address to listen on. */
  readonly host: string;
  /** TCP port to listen on (0 picks a free port). */
  readonly port: number;
  /** Time source for the shutdown timeout. */
  readonly clock: Clock;
  /** Source of `SIGINT` and `SIGTERM`. */
  readonly signals: SignalSource;
}

/** A listening server. */
export interface RunningServer {
  /** The application that is listening. */
  readonly app: ServerInstance;
  /**
   * Settles with the exit code once a shutdown signal has been handled and the
   * server is closed. Never settles while no signal arrives.
   */
  readonly stopped: Promise<number>;
}

async function closeGracefully(app: ServerInstance, clock: Clock): Promise<number> {
  let timer: TimerHandle | undefined;
  const closed = app.close().then(
    () => EXIT_OK,
    (error: unknown) => {
      // The close failed; report it and let the process exit with a failure code.
      app.log.error({ err: error }, "closing the server failed");
      return EXIT_FAILURE;
    },
  );
  const timedOut = new Promise<number>((resolve) => {
    timer = clock.setTimeout(() => {
      // In-flight requests did not finish in time: cut them off so the process can exit.
      app.log.error({ timeoutMs: SHUTDOWN_TIMEOUT_MS }, "shutdown timed out, closing connections");
      app.server.closeAllConnections();
      resolve(EXIT_FAILURE);
    }, SHUTDOWN_TIMEOUT_MS);
  });
  const exitCode = await Promise.race([closed, timedOut]);
  if (timer !== undefined) {
    clock.clearTimeout(timer);
  }
  return exitCode;
}

/**
 * Starts listening and arranges a graceful shutdown on `SIGINT` and `SIGTERM`.
 *
 * On the first signal the server stops accepting connections and lets
 * in-flight requests finish, for at most {@link SHUTDOWN_TIMEOUT_MS}; after
 * that the remaining connections are closed. Further signals are ignored while
 * the shutdown runs.
 *
 * @param options - Application, address, clock and signal source.
 * @returns The running server.
 * @throws {Error} When the server cannot listen (for example the port is in use).
 */
export async function runServer(options: RunServerOptions): Promise<RunningServer> {
  const { app, clock, signals } = options;
  await app.listen({ host: options.host, port: options.port });
  const stopped = new Promise<number>((resolve) => {
    let shuttingDown = false;
    const onSignal = (): void => {
      if (shuttingDown) {
        return;
      }
      shuttingDown = true;
      app.log.info("shutdown signal received, closing the server");
      void closeGracefully(app, clock).then(resolve);
    };
    for (const signal of SHUTDOWN_SIGNALS) {
      signals.once(signal, onSignal);
    }
  });
  return { app, stopped };
}
