import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";

import { z } from "zod";

import type { FakeClock } from "@openresus/kernel";

import type { IncomingMessage, Server, ServerResponse } from "node:http";

/** Longest step a test may move the server clock by: one day, in milliseconds. */
export const MAX_ADVANCE_MS = 86_400_000;

const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_METHOD_NOT_ALLOWED = 405;

/** Body of `POST /advance`: the step in milliseconds. */
const AdvanceRequestSchema = z.strictObject({
  ms: z.int().min(1).max(MAX_ADVANCE_MS),
});

/** A running clock control. */
export interface ClockControl {
  /** Port the control is bound to (the operating system picks it when the options ask for port 0). */
  readonly port: number;
  /** Stops listening and closes the open connections. */
  readonly stop: () => Promise<void>;
}

/** Where the clock control listens and which clock it moves. */
export interface ClockControlOptions {
  readonly clock: FakeClock;
  readonly host: string;
  /** Port to listen on; 0 lets the operating system pick a free one. */
  readonly port: number;
  /** SQLite file of the session server. `POST /purge-sessions` deletes its sessions and custom setup profiles. */
  readonly databasePath: string;
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(Buffer.from(chunk as Uint8Array));
  }
  return Buffer.concat(chunks).toString("utf8");
}

function parseAdvance(text: string): number | undefined {
  try {
    const result = AdvanceRequestSchema.safeParse(JSON.parse(text));
    return result.success ? result.data.ms : undefined;
  } catch {
    // The body is not JSON: the request is refused as invalid.
    return undefined;
  }
}

function answer(response: ServerResponse, status: number): void {
  response.writeHead(status).end();
}

function purgeSessions(databasePath: string): void {
  const database = new DatabaseSync(databasePath);
  try {
    database.exec("PRAGMA foreign_keys = ON");
    database.exec("PRAGMA busy_timeout = 2000");
    database.exec("DELETE FROM sessions");
    // Custom profiles outlive their session. Every profile gets the id of the fixed random source,
    // so a second profile of the worker (ST-01 and ST-08) would be refused as a duplicate.
    database.exec("DELETE FROM setup_profiles");
  } finally {
    database.close();
  }
}

async function advance(
  clock: FakeClock,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (request.method !== "POST") {
    answer(response, HTTP_METHOD_NOT_ALLOWED);
    return;
  }
  const ms = parseAdvance(await readBody(request));
  if (ms === undefined) {
    answer(response, HTTP_BAD_REQUEST);
    return;
  }
  clock.advanceBy(ms);
  answer(response, HTTP_NO_CONTENT);
}

async function handle(
  options: ClockControlOptions,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (request.url === "/advance") {
    await advance(options.clock, request, response);
    return;
  }
  if (request.url !== "/purge-sessions") {
    answer(response, HTTP_NOT_FOUND);
    return;
  }
  if (request.method !== "POST") {
    answer(response, HTTP_METHOD_NOT_ALLOWED);
    return;
  }
  purgeSessions(options.databasePath);
  answer(response, HTTP_NO_CONTENT);
}

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve) => {
    server.close(() => {
      resolve();
    });
    server.closeAllConnections();
  });
}

/**
 * Starts the control that lets a test move the fake clock of the session
 * server: `POST /advance` with `{ "ms": <whole number> }` answers 204, and
 * `POST /purge-sessions` deletes every stored session and the custom setup profiles
 * so the next session can reuse the fixed code, id and token.
 *
 * The session server runs on a fake clock so that its session time (and with it
 * every waveform) is the same in every run; the rate limits of the server use
 * the same clock, so a test moves it past their windows instead of waiting.
 */
export function startClockControl(options: ClockControlOptions): Promise<ClockControl> {
  const server = createServer((request, response) => {
    handle(options, request, response).catch(() => {
      // Moving the clock or deleting the sessions failed: report it to the test.
      answer(response, HTTP_BAD_REQUEST);
    });
  });
  // Node closes an idle keep-alive connection 6 s after its last request (5 s keep-alive timeout plus
  // 1 s). A test that sends its next request just then (a loaded machine makes the gap of two steps
  // about that long) wrote to a socket the server was closing and got ECONNRESET. The control
  // keeps its connections open until it stops (`closeServer` closes them).
  server.keepAliveTimeout = 0;
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port, options.host, () => {
      const address = server.address();
      if (address === null || typeof address === "string") {
        reject(new Error("The clock control is not listening on a TCP port."));
        return;
      }
      resolve({ port: address.port, stop: () => closeServer(server) });
    });
  });
}
