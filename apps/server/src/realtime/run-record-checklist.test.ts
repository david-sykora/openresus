import { afterEach, describe, expect, it } from "vitest";

import { startGatewayServer } from "./fixtures.test-support.js";
import {
  lastState,
  openRoom,
  send,
  storedEntries,
  storedOfTypes,
} from "./run-record-fixtures.test-support.js";

import type { Storage } from "../storage/index.js";
import type { GatewayHarness } from "./fixtures.test-support.js";
import type { RecordRoom } from "./run-record-fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];
const DATABASES: Storage[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
  for (const storage of DATABASES.splice(0)) {
    storage.close();
  }
});

const NOT_FOUND = { ok: false, error: "notFound" };
const INVALID = { ok: false, error: "invalidPayload" };
const CONFLICT = { ok: false, error: "conflict" };
const SELECT_SCENARIO = { type: "selectScenario", scenarioId: "als-adult" };
const COMPILED_ID = "scenario:als-adult:v2";

describe("the checklist of the run", () => {
  it("starts a session with no checklist", async () => {
    const room = await openRoom(OPEN);
    await room.instructor.roundTrip();

    expect(lastState(room.instructor).checklistId).toBeNull();
  });

  it("refuses selectChecklist from a client as invalid: only a scenario brings a checklist", async () => {
    const room = await openRoom(OPEN);

    for (const checklistId of ["als-adult", COMPILED_ID, null]) {
      expect(await send(room, { type: "selectChecklist", checklistId })).toMatchObject(INVALID);
    }
    expect(storedOfTypes(room, ["selectChecklist"])).toHaveLength(0);
  });

  it("a selected scenario logs its compiled checklist and tells instructors and devices", async () => {
    const room = await openRoom(OPEN);
    const device = await room.harness.joinDevice(room.session);

    expect(await send(room, SELECT_SCENARIO)).toEqual({ ok: true });
    await device.roundTrip();

    expect(storedOfTypes(room, ["selectChecklist"])[0]).toMatchObject({
      source: "instructor",
      payload: { checklistId: COMPILED_ID },
    });
    expect(lastState(room.instructor).checklistId).toBe(COMPILED_ID);
    expect(lastState(device).checklistId).toBe(COMPILED_ID);
  });

  it("taking the scenario back logs a selection of none", async () => {
    const room = await openRoom(OPEN);
    await send(room, SELECT_SCENARIO);

    expect(await send(room, { type: "selectScenario", scenarioId: null })).toEqual({ ok: true });
    await room.instructor.roundTrip();

    expect(storedOfTypes(room, ["selectChecklist"]).map((entry) => entry.payload)).toEqual([
      { checklistId: COMPILED_ID },
      { checklistId: null },
    ]);
    expect(lastState(room.instructor).checklistId).toBeNull();
  });
});

describe("markCriterion", () => {
  it("refuses a mark while no checklist is selected with conflict", async () => {
    const room = await openRoom(OPEN);

    expect(
      await send(room, { type: "markCriterion", criterionId: "start-cpr", mark: "met" }),
    ).toMatchObject(CONFLICT);
    await send(room, SELECT_SCENARIO);
    await send(room, { type: "selectScenario", scenarioId: null });
    expect(
      await send(room, { type: "markCriterion", criterionId: "start-cpr", mark: "met" }),
    ).toMatchObject(CONFLICT);
    expect(storedOfTypes(room, ["markCriterion"])).toHaveLength(0);
  });

  it("logs met, notMet and clear marks of the criteria of the selected checklist", async () => {
    const room = await openRoom(OPEN);
    await send(room, SELECT_SCENARIO);
    room.harness.clock.advanceBy(8000);

    for (const mark of ["met", "notMet", "clear"]) {
      expect(
        await send(room, { type: "markCriterion", criterionId: "leader-roles", mark }),
      ).toEqual({
        ok: true,
      });
    }

    expect(storedOfTypes(room, ["markCriterion"]).map((entry) => entry.payload)).toEqual([
      { criterionId: "leader-roles", mark: "met" },
      { criterionId: "leader-roles", mark: "notMet" },
      { criterionId: "leader-roles", mark: "clear" },
    ]);
    expect(storedOfTypes(room, ["markCriterion"])[0]).toMatchObject({ sessionTimeMs: 8000 });
  });

  it("refuses a criterion that the compiled checklist does not have with notFound", async () => {
    const room = await openRoom(OPEN);
    await send(room, SELECT_SCENARIO);

    expect(
      await send(room, { type: "markCriterion", criterionId: "airway-open", mark: "met" }),
    ).toMatchObject(NOT_FOUND);
    expect(
      await send(room, { type: "markCriterion", criterionId: "head-tilt", mark: "met" }),
    ).toMatchObject(NOT_FOUND);
    expect(
      await send(room, { type: "markCriterion", criterionId: "Start CPR", mark: "met" }),
    ).toMatchObject(INVALID);
    expect(
      await send(room, { type: "markCriterion", criterionId: "start-cpr", mark: "maybe" }),
    ).toMatchObject(INVALID);
    expect(storedOfTypes(room, ["markCriterion"])).toHaveLength(0);
  });

  it("applies the rules of the stated time to atMs", async () => {
    const room = await openRoom(OPEN);
    await send(room, SELECT_SCENARIO);
    room.harness.clock.advanceBy(10_000);
    await send(room, { type: "startRun" });
    room.harness.clock.advanceBy(10_000);
    const mark = { type: "markCriterion", criterionId: "leader-roles", mark: "met" };

    expect(await send(room, { ...mark, atMs: 20_001 })).toMatchObject(INVALID);
    expect(await send(room, { ...mark, atMs: 9999 })).toMatchObject(INVALID);
    expect(await send(room, { ...mark, atMs: 10_000 })).toEqual({ ok: true });
    expect(await send(room, { ...mark, atMs: 20_000 })).toEqual({ ok: true });
    expect(storedOfTypes(room, ["markCriterion"])).toHaveLength(2);
  });
});

describe("setCategoryNote", () => {
  it("refuses every category without a scenario with notFound", async () => {
    const room = await openRoom(OPEN);

    for (const categoryId of ["airway", "exposure", "team-work"]) {
      expect(await send(room, { type: "setCategoryNote", categoryId, text: "x" })).toMatchObject(
        NOT_FOUND,
      );
    }
    expect(storedOfTypes(room, ["setCategoryNote"])).toHaveLength(0);
  });

  it("accepts an empty text, which clears the note, and a text of 2000 characters", async () => {
    const room = await openRoom(OPEN);
    await send(room, SELECT_SCENARIO);
    const note = { type: "setCategoryNote", categoryId: "vf-first-cycle" };

    expect(await send(room, { ...note, text: "" })).toEqual({ ok: true });
    expect(await send(room, { ...note, text: "x".repeat(2000) })).toEqual({ ok: true });
    expect(await send(room, { ...note, text: "x".repeat(2001) })).toMatchObject(INVALID);
  });

  it("validates setCategoryNote against the phases and the extra groups of the scenario", async () => {
    const room = await openRoom(OPEN);
    await send(room, SELECT_SCENARIO);

    expect(
      await send(room, { type: "setCategoryNote", categoryId: "vf-first-cycle", text: "x" }),
    ).toEqual({
      ok: true,
    });
    expect(
      await send(room, { type: "setCategoryNote", categoryId: "communication", text: "x" }),
    ).toEqual({
      ok: true,
    });
    expect(
      await send(room, { type: "setCategoryNote", categoryId: "airway", text: "x" }),
    ).toMatchObject(NOT_FOUND);
  });
});

describe("the checklist across a server restart", () => {
  async function restart(room: RecordRoom): Promise<RecordRoom> {
    await room.harness.app.close();
    DATABASES.push(room.harness.storage);
    const harness = await startGatewayServer({
      storage: room.harness.storage,
      wallClockStartMs: Date.parse("2026-10-11T16:14:00.000Z") + 600_000,
    });
    OPEN.push(harness);
    const instructor = await harness.joinInstructor(room.session);
    await instructor.roundTrip();
    return { harness, session: room.session, instructor };
  }

  it("rebuilds the compiled checklist from the event log", async () => {
    const room = await openRoom(OPEN);
    await send(room, SELECT_SCENARIO);
    const after = await restart(room);

    expect(lastState(after.instructor).checklistId).toBe(COMPILED_ID);
    expect(
      await send(after, { type: "markCriterion", criterionId: "start-cpr", mark: "met" }),
    ).toEqual({ ok: true });
    expect(storedOfTypes(after, ["markCriterion"])).toHaveLength(1);
  });

  it("rebuilds a scenario that was taken back as no checklist, and refuses a mark", async () => {
    const room = await openRoom(OPEN);
    await send(room, SELECT_SCENARIO);
    await send(room, { type: "selectScenario", scenarioId: null });
    const after = await restart(room);

    expect(lastState(after.instructor).checklistId).toBeNull();
    expect(
      await send(after, { type: "markCriterion", criterionId: "start-cpr", mark: "met" }),
    ).toMatchObject(CONFLICT);
    expect(storedEntries(after).filter((entry) => entry.type === "selectChecklist")).toHaveLength(
      2,
    );
  });
});
