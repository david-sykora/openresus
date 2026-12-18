import { z } from "zod";

import {
  PatientSnapshotSchema,
  ScenarioProgressSchema,
  SessionStateSchema,
} from "@openresus/protocol";
import type {
  EventLogEntry,
  PatientSnapshot,
  ScenarioProgress,
  SessionState,
} from "@openresus/protocol";

import { TICK_INTERVAL_MS } from "../../runtime/patient-session-runtime.js";
import { setupDeviceRoom } from "../device-command-fixtures.test-support.js";
import { send } from "../run-record-fixtures.test-support.js";

import type { DeviceRoom } from "../device-command-fixtures.test-support.js";
import type { GatewayHarness } from "../fixtures.test-support.js";

/** A session with a device (the first of the room) and an instructor for the tests of the scenario runtime. */
export interface ScenarioRoom extends DeviceRoom {
  /** The `at` of the next action the device sends; each action needs its own, as a repeated one counts once. */
  nextAt: number;
}

/**
 * Starts a server and joins two devices and an instructor.
 *
 * @param open - The list the caller closes after each test.
 * @returns The room.
 */
export async function scenarioRoom(open: GatewayHarness[]): Promise<ScenarioRoom> {
  const room = await setupDeviceRoom(open);
  return Object.assign(room, { nextAt: 1 });
}

/** The acknowledgement of a command the session accepted. */
const AcceptedSchema = z.object({ ok: z.literal(true) }).strict();

/**
 * Sends an instructor command and fails unless the session accepted it.
 *
 * @param room - The room.
 * @param body - The command.
 * @throws Error when the acknowledgement is not `{ ok: true }`.
 */
async function sendAccepted(
  room: DeviceRoom,
  body: Readonly<Record<string, unknown>>,
): Promise<void> {
  const ack = await send(room, body);
  if (!AcceptedSchema.safeParse(ack).success) {
    throw new Error(`the session refused ${JSON.stringify(body)}: ${JSON.stringify(ack)}`);
  }
}

/**
 * Starts a server with a room, selects a scenario and starts the run, one second apart each.
 *
 * @param open - The list the caller closes after each test.
 * @param scenarioId - The scenario to select.
 * @returns The room, one second into the run.
 */
export async function beginScenario(
  open: GatewayHarness[],
  scenarioId: string,
): Promise<ScenarioRoom> {
  const room = await scenarioRoom(open);
  await sendAccepted(room, { type: "selectScenario", scenarioId });
  advance(room, 1000);
  await sendAccepted(room, { type: "startRun" });
  advance(room, 1000);
  return room;
}

/**
 * Marks tasks of the scenario as met, one command each, and fails unless each is accepted.
 *
 * @param room - The room.
 * @param tasks - The criterion ids of the tasks.
 */
export async function markMet(room: DeviceRoom, ...tasks: readonly string[]): Promise<void> {
  for (const criterionId of tasks) {
    await sendAccepted(room, { type: "markCriterion", criterionId, mark: "met" });
  }
}

/**
 * Moves the session clock tick by tick, so the patient and the scenario are evaluated as often as in
 * a real run.
 *
 * @param room - The room.
 * @param ms - How much simulation time passes if the run is not paused.
 */
export function advance(room: DeviceRoom, ms: number): void {
  for (let elapsed = 0; elapsed < ms; elapsed += TICK_INTERVAL_MS) {
    room.harness.clock.advanceBy(TICK_INTERVAL_MS);
  }
}

/**
 * A shock of the device of the room.
 *
 * @param room - The room.
 * @param energyJ - Energy in joules.
 * @param synchronized - Whether the shock is synchronised.
 * @returns The acknowledgement as it arrived.
 */
export async function shock(
  room: ScenarioRoom,
  energyJ: number,
  synchronized = false,
): Promise<unknown> {
  const at = room.nextAt;
  room.nextAt += 1;
  return room.first.request("device:action", {
    type: "defibrillate",
    energyJ,
    synchronized,
    shockNumber: at,
    at,
  });
}

/**
 * A device action without further fields than the time.
 *
 * @param room - The room.
 * @param type - The action type (`analysisStarted`).
 * @param fields - The other fields of the action.
 * @returns The acknowledgement as it arrived.
 */
export async function action(
  room: ScenarioRoom,
  type: string,
  fields: Readonly<Record<string, unknown>> = {},
): Promise<unknown> {
  const at = room.nextAt;
  room.nextAt += 1;
  return room.first.request("device:action", { type, at, ...fields });
}

/**
 * The `scenario:progress` the instructor received so far.
 *
 * @param room - The room.
 * @returns The views, oldest first.
 */
export async function progressViews(room: DeviceRoom): Promise<readonly ScenarioProgress[]> {
  await room.instructor.roundTrip();
  return room.instructor
    .payloads("scenario:progress")
    .map((payload) => ScenarioProgressSchema.parse(payload));
}

/**
 * The latest `scenario:progress` of the instructor.
 *
 * @param room - The room.
 * @returns The view.
 */
export async function lastProgress(room: DeviceRoom): Promise<ScenarioProgress> {
  const last = (await progressViews(room)).at(-1);
  if (last === undefined) {
    throw new Error("no scenario:progress was received");
  }
  return last;
}

/**
 * The latest `session:state` a client received.
 *
 * @param room - The room.
 * @param device - Read the device's state instead of the instructor's.
 * @returns The state.
 */
export async function lastState(room: DeviceRoom, device = false): Promise<SessionState> {
  const client = device ? room.first : room.instructor;
  await client.roundTrip();
  return SessionStateSchema.parse(client.payloads("session:state").at(-1));
}

/**
 * The latest snapshot the instructor received.
 *
 * @param room - The room.
 * @returns The snapshot.
 */
export async function lastSnapshot(room: DeviceRoom): Promise<PatientSnapshot> {
  await room.instructor.roundTrip();
  const last = room.instructor.payloads("patient:snapshot").at(-1);
  return PatientSnapshotSchema.parse(last);
}

/**
 * The entries of the stored event log of the session, in `seq` order.
 *
 * @param room - The room.
 * @returns The entries.
 */
export function storedLog(room: DeviceRoom): readonly EventLogEntry[] {
  return room.harness.storage.eventLog.listBySession(room.session.sessionId, { limit: 500 });
}

/**
 * The phases the scenario entered, in order.
 *
 * @param room - The room.
 * @returns The ids of the phases of the stored `scenarioPhaseEntered` entries.
 */
export function pathOf(room: DeviceRoom): readonly string[] {
  return logOfTypes(room, "scenarioPhaseEntered").flatMap((entry) =>
    entry.type === "scenarioPhaseEntered" ? [entry.payload.toPhaseId] : [],
  );
}

/**
 * The rhythm of the patient half a second later.
 *
 * @param room - The room.
 * @returns The rhythm id of the latest snapshot after 500 ms.
 */
export async function rhythmNow(room: DeviceRoom): Promise<string> {
  advance(room, 500);
  return (await lastSnapshot(room)).rhythm.id;
}

/**
 * The stored entries of some types.
 *
 * @param room - The room.
 * @param types - The entry types.
 * @returns The entries, oldest first.
 */
export function logOfTypes(
  room: DeviceRoom,
  ...types: readonly string[]
): readonly EventLogEntry[] {
  return storedLog(room).filter((entry) => types.includes(entry.type));
}
