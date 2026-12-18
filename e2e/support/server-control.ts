import { CreateSessionResponseSchema } from "@openresus/protocol";
import type { CreateSessionResponse } from "@openresus/protocol";

import {
  FIXED_INSTRUCTOR_TOKEN,
  FIXED_SESSION_CODE,
  FIXED_SESSION_ID,
} from "./fixed-secure-random.js";
import { InstructorConnection } from "./instructor-connection.js";

import type { WorkerServers } from "./worker-servers.js";
import type { APIRequestContext } from "@playwright/test";

/** The device a test session allows unless the test names others. */
const DEFAULT_DEVICES: readonly string[] = ["monitor-l15"];

/** Past the one-minute windows of the rate limits of the session server. */
export const RATE_LIMIT_WINDOW_STEP_MS = 61_000;

/**
 * What a test may do to the session server besides talking the protocol: move
 * its fake clock and create sessions over REST.
 */
export class ServerControl {
  /** The session server and clock control of this test's worker. */
  public readonly servers: WorkerServers;
  private readonly request: APIRequestContext;

  public constructor(request: APIRequestContext, servers: WorkerServers) {
    this.request = request;
    this.servers = servers;
  }

  /** Deletes every stored session and the custom setup profiles so the next session can reuse the fixed identity. */
  public async purgeSessions(): Promise<void> {
    const response = await this.request.post(`${this.servers.controlOrigin}/purge-sessions`);
    if (!response.ok()) {
      throw new Error(`The session purge was refused (${String(response.status())}).`);
    }
  }

  /**
   * Ends the fixed session when one is still running, then deletes its row.
   * The in-memory runtime has to be released before the row is deleted, or the
   * next session with the same id would continue the old one.
   */
  public async releaseFixedSession(): Promise<void> {
    const existing = await InstructorConnection.tryJoin(
      {
        sessionId: FIXED_SESSION_ID,
        sessionCode: FIXED_SESSION_CODE,
        instructorToken: FIXED_INSTRUCTOR_TOKEN,
      },
      this,
    );
    if (existing !== undefined) {
      try {
        await existing.command({ type: "endSession" });
      } finally {
        existing.close();
      }
    }
    await this.purgeSessions();
  }

  /** Moves the fake clock of the session server forward. */
  public async advanceClock(ms: number): Promise<void> {
    const response = await this.request.post(`${this.servers.controlOrigin}/advance`, {
      data: { ms },
    });
    if (!response.ok()) {
      throw new Error(
        `The clock control refused the step of ${String(ms)} ms (${String(response.status())}).`,
      );
    }
  }

  /**
   * Creates a session that allows the given devices, MonitorL15 by default. The clock moves
   * past the rate limit windows first, so any number of tests can create sessions; session
   * time of the new session starts at 0 at its first join.
   */
  public async createSession(
    devices: readonly string[] = DEFAULT_DEVICES,
  ): Promise<CreateSessionResponse> {
    await this.advanceClock(RATE_LIMIT_WINDOW_STEP_MS);
    await this.releaseFixedSession();
    const response = await this.request.post(`${this.servers.apiOrigin}/api/sessions`, {
      data: { allowedDevices: devices },
    });
    if (response.status() !== 201) {
      throw new Error(`The session was not created (${String(response.status())}).`);
    }
    return CreateSessionResponseSchema.parse(await response.json());
  }
}
