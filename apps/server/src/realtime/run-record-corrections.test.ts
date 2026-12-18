import { afterEach, describe, expect, it } from "vitest";

import { foldTimeline } from "@openresus/timeline";

import {
  openRoom,
  recordNote,
  send,
  storedEntries,
  storedOfTypes,
} from "./run-record-fixtures.test-support.js";
import { MAX_CORRECTIONS_PER_ENTRY } from "./run-record-targets.js";

import type { GatewayHarness } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

const NOT_FOUND = { ok: false, error: "notFound" };
const INVALID = { ok: false, error: "invalidPayload" };
const CONFLICT = { ok: false, error: "conflict" };

describe("amendEvent", () => {
  it("logs an amendment as a new entry and leaves the amended entry as it was stored", async () => {
    const room = await openRoom(OPEN);
    const seq = await recordNote(room, { catalogueItemId: "adrenaline", doseText: "1 mg" });
    const before = storedEntries(room);

    room.harness.clock.advanceBy(2000);
    expect(await send(room, { type: "amendEvent", targetSeq: seq, doseText: "0,5 mg" })).toEqual({
      ok: true,
    });

    const after = storedEntries(room);
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after).toHaveLength(before.length + 1);
    expect(after.at(-1)).toMatchObject({
      type: "amendEvent",
      source: "instructor",
      sessionTimeMs: 2000,
      payload: { targetSeq: seq, doseText: "0,5 mg" },
    });
  });

  it("can amend an entry again", async () => {
    const room = await openRoom(OPEN);
    const seq = await recordNote(room, { text: "first" });

    expect(await send(room, { type: "amendEvent", targetSeq: seq, text: "second" })).toEqual({
      ok: true,
    });
    expect(await send(room, { type: "amendEvent", targetSeq: seq, text: "third" })).toEqual({
      ok: true,
    });
    expect(storedOfTypes(room, ["amendEvent"])).toHaveLength(2);
  });

  it("refuses an amendment that changes nothing", async () => {
    const room = await openRoom(OPEN);
    const seq = await recordNote(room);

    expect(await send(room, { type: "amendEvent", targetSeq: seq })).toMatchObject(INVALID);
  });

  it("refuses an amendment of an entry that does not exist", async () => {
    const room = await openRoom(OPEN);

    expect(await send(room, { type: "amendEvent", targetSeq: 999, text: "x" })).toMatchObject(
      NOT_FOUND,
    );
    expect(storedOfTypes(room, ["amendEvent"])).toHaveLength(0);
  });

  it("refuses an amendment of an entry that is not a recordEvent, automatic ones included", async () => {
    const room = await openRoom(OPEN);
    await send(room, { type: "setFlags", flags: { cprInProgress: true } });
    const automatic = storedOfTypes(room, ["sessionStarted", "setFlags"]);
    await send(room, { type: "selectScenario", scenarioId: "als-adult" });
    await send(room, { type: "markCriterion", criterionId: "start-cpr", mark: "met" });
    const mark = storedOfTypes(room, ["markCriterion"]);

    expect(automatic).toHaveLength(2);
    for (const target of [...automatic, ...mark]) {
      expect(
        await send(room, { type: "amendEvent", targetSeq: target.seq, text: "x" }),
      ).toMatchObject(INVALID);
    }
    expect(storedOfTypes(room, ["amendEvent"])).toHaveLength(0);
  });

  it("refuses an amendment of a retracted entry with conflict", async () => {
    const room = await openRoom(OPEN);
    const seq = await recordNote(room);
    await send(room, { type: "retractEvent", targetSeq: seq });

    expect(await send(room, { type: "amendEvent", targetSeq: seq, text: "x" })).toMatchObject(
      CONFLICT,
    );
  });

  it("applies the rule of the stated time to an amended time", async () => {
    const room = await openRoom(OPEN);
    room.harness.clock.advanceBy(5000);
    await send(room, { type: "startRun" });
    room.harness.clock.advanceBy(5000);
    const seq = await recordNote(room);

    expect(
      await send(room, { type: "amendEvent", targetSeq: seq, occurredAtMs: 10_001 }),
    ).toMatchObject(INVALID);
    expect(
      await send(room, { type: "amendEvent", targetSeq: seq, occurredAtMs: 4999 }),
    ).toMatchObject(INVALID);
    expect(await send(room, { type: "amendEvent", targetSeq: seq, occurredAtMs: 7000 })).toEqual({
      ok: true,
    });
  });
});

describe("retractEvent", () => {
  it("logs a retraction as a new entry and leaves the entry as it was stored", async () => {
    const room = await openRoom(OPEN);
    const seq = await recordNote(room, { catalogueItemId: "adrenaline" });
    const before = storedEntries(room);

    expect(await send(room, { type: "retractEvent", targetSeq: seq })).toEqual({ ok: true });

    const after = storedEntries(room);
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after.at(-1)).toMatchObject({ type: "retractEvent", payload: { targetSeq: seq } });
    expect(room.harness.storage.eventLog.isRetracted(room.session.sessionId, seq)).toBe(true);
  });

  it("retracts an amended entry and the mark of a criterion", async () => {
    const room = await openRoom(OPEN);
    const seq = await recordNote(room);
    await send(room, { type: "amendEvent", targetSeq: seq, text: "second" });
    await send(room, { type: "selectScenario", scenarioId: "als-adult" });
    await send(room, { type: "markCriterion", criterionId: "start-cpr", mark: "met" });
    const [mark] = storedOfTypes(room, ["markCriterion"]);

    expect(await send(room, { type: "retractEvent", targetSeq: seq })).toEqual({ ok: true });
    expect(await send(room, { type: "retractEvent", targetSeq: mark?.seq ?? 0 })).toEqual({
      ok: true,
    });
  });

  it("refuses a retraction of an entry that does not exist", async () => {
    const room = await openRoom(OPEN);

    expect(await send(room, { type: "retractEvent", targetSeq: 999 })).toMatchObject(NOT_FOUND);
  });

  it("refuses a retraction of automatic entries and of corrections", async () => {
    const room = await openRoom(OPEN);
    const seq = await recordNote(room);
    await send(room, { type: "amendEvent", targetSeq: seq, text: "second" });
    await send(room, { type: "annotateEvent", targetSeq: seq, text: "comment" });
    await send(room, { type: "setFlags", flags: { cprInProgress: true } });
    const targets = storedOfTypes(room, [
      "sessionStarted",
      "setFlags",
      "amendEvent",
      "annotateEvent",
    ]);

    expect(targets).toHaveLength(4);
    for (const target of targets) {
      expect(await send(room, { type: "retractEvent", targetSeq: target.seq })).toMatchObject(
        INVALID,
      );
    }
    expect(storedOfTypes(room, ["retractEvent"])).toHaveLength(0);
  });

  it("refuses a second retraction of the same entry with conflict", async () => {
    const room = await openRoom(OPEN);
    const seq = await recordNote(room);
    await send(room, { type: "retractEvent", targetSeq: seq });

    expect(await send(room, { type: "retractEvent", targetSeq: seq })).toMatchObject(CONFLICT);
    expect(storedOfTypes(room, ["retractEvent"])).toHaveLength(1);
  });
});

describe("corrections of one entry", () => {
  it("refuses the 51st amendment or comment of one entry with conflict", async () => {
    const room = await openRoom(OPEN);
    const seq = await recordNote(room, { text: "note" });
    const other = await recordNote(room, { text: "other" });
    expect(MAX_CORRECTIONS_PER_ENTRY).toBe(50);
    for (let index = 0; index < MAX_CORRECTIONS_PER_ENTRY; index += 1) {
      // Spread over time, so the instructor stays within the message rate of a socket.
      room.harness.clock.advanceBy(100);
      const type = index % 2 === 0 ? "annotateEvent" : "amendEvent";
      expect(await send(room, { type, targetSeq: seq, text: String(index) })).toEqual({ ok: true });
    }
    expect(await send(room, { type: "annotateEvent", targetSeq: seq, text: "x" })).toMatchObject(
      CONFLICT,
    );
    expect(await send(room, { type: "amendEvent", targetSeq: seq, text: "x" })).toMatchObject(
      CONFLICT,
    );
    expect(await send(room, { type: "retractEvent", targetSeq: seq })).toEqual({ ok: true });
    expect(await send(room, { type: "annotateEvent", targetSeq: other, text: "x" })).toEqual({
      ok: true,
    });
  });
});

describe("annotateEvent", () => {
  it("comments on an automatic entry and leaves it as it was stored", async () => {
    const room = await openRoom(OPEN);
    const device = await room.harness.joinDevice(room.session);
    await device.request("device:action", {
      type: "defibrillate",
      energyJ: 150,
      synchronized: false,
      shockNumber: 1,
      at: 10,
    });
    const [shock] = storedOfTypes(room, ["defibrillate"]);
    const before = storedEntries(room);

    expect(
      await send(room, { type: "annotateEvent", targetSeq: shock?.seq ?? 0, text: "Too early" }),
    ).toEqual({ ok: true });

    const after = storedEntries(room);
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after.at(-1)).toMatchObject({
      type: "annotateEvent",
      payload: { targetSeq: shock?.seq, text: "Too early" },
    });
  });

  it("comments on any entry: a record, a server entry, a retracted entry and a comment", async () => {
    const room = await openRoom(OPEN);
    const seq = await recordNote(room);
    await send(room, { type: "retractEvent", targetSeq: seq });
    const [started] = storedOfTypes(room, ["sessionStarted"]);
    await send(room, { type: "annotateEvent", targetSeq: seq, text: "first" });
    const [comment] = storedOfTypes(room, ["annotateEvent"]);

    for (const targetSeq of [seq, started?.seq ?? 0, comment?.seq ?? 0]) {
      expect(await send(room, { type: "annotateEvent", targetSeq, text: "x" })).toEqual({
        ok: true,
      });
    }
  });

  it("refuses a comment on an entry that does not exist", async () => {
    const room = await openRoom(OPEN);

    expect(await send(room, { type: "annotateEvent", targetSeq: 999, text: "x" })).toMatchObject(
      NOT_FOUND,
    );
  });

  it("refuses a comment of 0 or 501 characters and accepts 1 and 500", async () => {
    const room = await openRoom(OPEN);
    const seq = await recordNote(room);

    for (const [length, accepted] of [
      [0, false],
      [1, true],
      [500, true],
      [501, false],
    ] as const) {
      const reply = await send(room, {
        type: "annotateEvent",
        targetSeq: seq,
        text: "x".repeat(length),
      });

      expect(reply).toMatchObject(accepted ? { ok: true } : INVALID);
    }
  });
});

describe("the log after corrections", () => {
  it("folds to the corrected timeline while the stored entries stay as they were", async () => {
    const room = await openRoom(OPEN);
    room.harness.clock.advanceBy(30_000);
    const seq = await recordNote(room, { catalogueItemId: "adrenaline", doseText: "1 mg" });
    const original = storedOfTypes(room, ["recordEvent"]);
    await send(room, {
      type: "amendEvent",
      targetSeq: seq,
      doseText: "0,5 mg",
      occurredAtMs: 20_000,
    });
    await send(room, { type: "annotateEvent", targetSeq: seq, text: "Wrong dose first" });

    const items = foldTimeline(storedEntries(room), { entryTypes: new Set(["recordEvent"]) });

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      seq,
      timeMs: 20_000,
      recordedAtMs: 30_000,
      edited: true,
      retracted: false,
      record: { catalogueItemId: "adrenaline", doseText: "0,5 mg" },
    });
    expect(items[0]?.annotations.map((annotation) => annotation.text)).toEqual([
      "Wrong dose first",
    ]);
    expect(storedOfTypes(room, ["recordEvent"])).toEqual(original);
  });
});
