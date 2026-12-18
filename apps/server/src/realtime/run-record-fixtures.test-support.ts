import { EventLogEntrySchema, SessionStateSchema } from "@openresus/protocol";
import type { CreateSessionResponse, EventLogEntry, SessionState } from "@openresus/protocol";

import { startGatewayServer } from "./fixtures.test-support.js";

import type { GatewayHarness, TestClient } from "./fixtures.test-support.js";

/** A session with one instructor joined (tests of the run record). */
export interface RecordRoom {
  readonly harness: GatewayHarness;
  readonly session: CreateSessionResponse;
  readonly instructor: TestClient;
}

/**
 * Starts a gateway with a session and an instructor.
 *
 * @param open - The list the caller closes after each test; the harness is added to it.
 * @returns The room.
 */
export async function openRoom(open: GatewayHarness[]): Promise<RecordRoom> {
  const harness = await startGatewayServer();
  open.push(harness);
  const session = await harness.createSession();
  const instructor = await harness.joinInstructor(session);
  return { harness, session, instructor };
}

/**
 * Sends an instructor command and waits for the answer.
 *
 * @param room - The room; any room with an instructor joined.
 * @param command - The command as sent on the wire.
 * @returns The acknowledgement as it arrived.
 */
export async function send(
  room: Pick<RecordRoom, "instructor">,
  command: Readonly<Record<string, unknown>>,
): Promise<unknown> {
  return room.instructor.request("instructor:command", command);
}

/**
 * Every entry of the session's log, as stored.
 *
 * @param room - The room.
 * @returns The entries in `seq` order.
 */
export function storedEntries(room: RecordRoom): readonly EventLogEntry[] {
  return room.harness.storage.eventLog.listBySession(room.session.sessionId);
}

/**
 * The stored entries of some types.
 *
 * @param room - The room.
 * @param types - The entry types.
 * @returns The matching entries in `seq` order.
 */
export function storedOfTypes(
  room: RecordRoom,
  types: readonly string[],
): readonly EventLogEntry[] {
  return storedEntries(room).filter((entry) => types.includes(entry.type));
}

/**
 * The newest `session:state` a client received.
 *
 * @param client - The client.
 * @returns The state.
 */
export function lastState(client: TestClient): SessionState {
  return SessionStateSchema.parse(client.payloads("session:state").at(-1));
}

/**
 * Logs a `recordEvent` and returns its `seq`.
 *
 * @param room - The room.
 * @param fields - The fields of the command.
 * @returns The `seq` of the new entry.
 */
export async function recordNote(
  room: RecordRoom,
  fields: Readonly<Record<string, unknown>> = { text: "Note" },
): Promise<number> {
  const reply = await send(room, { type: "recordEvent", ...fields });
  if (!(typeof reply === "object" && reply !== null && "ok" in reply && reply.ok === true)) {
    throw new Error("the test note was refused");
  }
  const entry = storedOfTypes(room, ["recordEvent"]).at(-1);
  if (entry === undefined) {
    throw new Error("the test note was not stored");
  }
  return EventLogEntrySchema.parse(entry).seq;
}
