import { createFakeClock } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";
import { TimeSyncRequestSchema } from "@openresus/protocol";

import { FakeSessionSocket } from "./fake-session-socket.test-support.js";
import {
  TEST_CLIENT_ID,
  TEST_SESSION_CODE,
  createRecordingLogger,
  joinAckWire,
} from "./fixtures.test-support.js";
import { createSessionClient } from "./session-client.js";

import type { RecordingLogger } from "./fixtures.test-support.js";
import type { JoinResult, SessionClient } from "./session-types.js";

/** Behaviour of the fake server that a test can change. */
export interface FakeServerState {
  /** Session time minus the local clock, in milliseconds. */
  offsetMs: number;
  /** `seq` of the snapshot in the join acknowledgement. */
  joinSnapshotSeq: number;
}

/** A client wired to a fake socket, a fake clock and a recording logger. */
export interface ClientHarness {
  readonly clock: FakeClock;
  readonly socket: FakeSessionSocket;
  readonly logger: RecordingLogger;
  readonly client: SessionClient;
  readonly server: FakeServerState;
}

/** Time to wait for an acknowledgement in tests. */
export const HARNESS_ACK_TIMEOUT_MS = 5000;

/** The local clock reading at the start of a test. */
export const HARNESS_START_MS = 1000;

/**
 * Creates a client whose fake server accepts the join and answers `time:sync`
 * with zero round trip time and a settable offset. Nothing is connected yet.
 */
export function createHarness(ackTimeoutMs = HARNESS_ACK_TIMEOUT_MS): ClientHarness {
  const clock = createFakeClock(HARNESS_START_MS);
  const socket = new FakeSessionSocket();
  const logger = createRecordingLogger();
  const server: FakeServerState = { offsetMs: 4000, joinSnapshotSeq: 0 };
  socket.respondTo("session:join", () =>
    joinAckWire(server.joinSnapshotSeq, clock.now() + server.offsetMs),
  );
  socket.respondTo("time:sync", (payload) => {
    const request = TimeSyncRequestSchema.parse(payload);
    return {
      ok: true,
      clientSentAt: request.clientSentAt,
      sessionTimeMs: clock.now() + server.offsetMs,
    };
  });
  const client = createSessionClient({
    socket,
    clock,
    clientId: TEST_CLIENT_ID,
    logger,
    ackTimeoutMs,
  });
  return { clock, socket, logger, client, server };
}

/** Lets pending promise callbacks run. */
export async function flush(): Promise<void> {
  for (let round = 0; round < 20; round += 1) {
    await Promise.resolve();
  }
}

/** Joins as `monitor-l15` and returns the result once the join and the first time sync are done. */
export async function joinHarness(harness: ClientHarness): Promise<JoinResult> {
  const joining = harness.client.joinAsDevice(TEST_SESSION_CODE, "monitor-l15");
  harness.socket.simulateConnect();
  return joining;
}
