import { afterEach, describe, expect, it } from "vitest";

import { ChecklistIdSchema, SessionTimeMsSchema } from "@openresus/protocol";

import { buildEntry, checklistSelectedEntry } from "../event-entry.js";
import { ERROR_LEVEL, loggedAt, startGatewayServer } from "../fixtures.test-support.js";

import type { GatewayHarness, TestClient } from "../fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

const AT = SessionTimeMsSchema.parse(0);
const NOT_PLAYABLE =
  "the scenario of the session is not among the built-in scenarios of this version";

interface Joined {
  readonly harness: GatewayHarness;
  readonly instructor: TestClient;
}

/** A log that selected a scenario and its checklist, then an instructor joins and the session is activated. */
async function joinedLogOf(scenarioId: string, checklistId: string): Promise<Joined> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  const session = await harness.createSession();
  const { eventLog } = harness.storage;
  eventLog.append(
    session.sessionId,
    buildEntry({ sessionTimeMs: AT }, "server", "scenarioSelected", {
      scenarioId,
      checklistId,
      scenarioMs: 0,
    }),
  );
  eventLog.append(
    session.sessionId,
    checklistSelectedEntry({ sessionTimeMs: AT }, ChecklistIdSchema.parse(checklistId)),
  );
  const instructor = await harness.joinInstructor(session);
  await instructor.roundTrip();
  return { harness, instructor };
}

describe("restoring a scenario", () => {
  it("a record whose scenario version is not the one this server builds is not played; the failure is logged", async () => {
    const { harness, instructor } = await joinedLogOf("als-adult", "scenario:als-adult:v7");

    expect(loggedAt(harness, ERROR_LEVEL).map((line) => line.msg)).toEqual([NOT_PLAYABLE]);
    expect(instructor.payloads("scenario:progress")).toEqual([]);
  });

  it("a record that names a scenario this server does not have is not played either", async () => {
    const { harness, instructor } = await joinedLogOf(
      "no-such-scenario",
      "scenario:no-such-scenario:v1",
    );

    expect(loggedAt(harness, ERROR_LEVEL).map((line) => line.msg)).toEqual([NOT_PLAYABLE]);
    expect(instructor.payloads("scenario:progress")).toEqual([]);
  });

  it("a record of the current version is played again", async () => {
    const { harness, instructor } = await joinedLogOf("als-adult", "scenario:als-adult:v2");

    expect(loggedAt(harness, ERROR_LEVEL)).toEqual([]);
    expect(instructor.payloads("scenario:progress")).toHaveLength(1);
  });
});
