import type { Clock, Rng, WallClock } from "@openresus/kernel";
import type { RhythmCatalogue } from "@openresus/physiology";

import type { ServerConfig } from "../config/config.js";
import type { SecureRandom } from "../domain/sessions/secure-random.js";
import type { SessionEndFeed } from "../domain/sessions/session-end-feed.js";
import type { Storage } from "../storage/index.js";
import type {
  FastifyBaseLogger,
  FastifyInstance,
  RawReplyDefaultExpression,
  RawRequestDefaultExpression,
  RawServerDefault,
} from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";

/**
 * Everything `createServer` needs from the outside. Nothing is read from
 * globals, so tests build a server with a fake clock, a seeded generator and a
 * logger that writes to memory.
 */
export interface ServerDeps {
  /** Validated configuration. */
  readonly config: ServerConfig;
  /** Time source: uptime, rate limits and the session time of the gateway. */
  readonly clock: Clock;
  /** Wall clock; the socket gateway reads it once per session to find the session's age. */
  readonly wallClock: WallClock;
  /** Seeded source of randomness (not secret), used for the session seed. */
  readonly rng: Rng;
  /** Secure source of randomness for session codes, instructor tokens and ids. */
  readonly secureRandom: SecureRandom;
  /** The open database; the routes and the socket gateway use its repositories. */
  readonly storage: Storage;
  /** Tells the socket gateway which sessions the expiry job ended (it closes their connections). */
  readonly sessionEnds: SessionEndFeed;
  /** Logger the whole application writes to (see `createLogger`). */
  readonly logger: FastifyBaseLogger;
  /**
   * The rhythm and preset catalogue of the patient model and of `GET /api/rhythms`
   * and `GET /api/presets`; the generated catalogue when absent.
   */
  readonly catalogue?: RhythmCatalogue;
}

/** The Fastify application with the Zod type provider, as returned by `createServer`. */
export type ServerInstance = FastifyInstance<
  RawServerDefault,
  RawRequestDefaultExpression,
  RawReplyDefaultExpression,
  FastifyBaseLogger,
  ZodTypeProvider
>;
