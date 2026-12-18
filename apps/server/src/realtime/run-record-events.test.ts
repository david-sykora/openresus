import { afterEach, describe, expect, it } from "vitest";

import { EventLogEntrySchema } from "@openresus/protocol";

import { FIRST_CLIENT_ID } from "./fixtures.test-support.js";
import {
  openRoom,
  send,
  storedEntries,
  storedOfTypes,
} from "./run-record-fixtures.test-support.js";

import type { GatewayHarness } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

const REFUSED_INVALID = { ok: false, error: "invalidPayload" };

describe("recordEvent: what is logged", () => {
  it("logs a catalogue item as an instructor entry that keeps the fields as sent", async () => {
    const room = await openRoom(OPEN);
    room.harness.clock.advanceBy(4000);
    const fields = {
      catalogueItemId: "adrenaline",
      doseText: "1 mg",
      route: "iv",
      text: "second dose",
    };

    expect(await send(room, { type: "recordEvent", ...fields })).toEqual({ ok: true });

    const [entry] = storedOfTypes(room, ["recordEvent"]);
    expect(entry).toMatchObject({ source: "instructor", sessionTimeMs: 4000, payload: fields });
  });

  it("keeps a dose that is not one of the offered doses", async () => {
    const room = await openRoom(OPEN);

    expect(
      await send(room, {
        type: "recordEvent",
        catalogueItemId: "adrenaline",
        doseText: "two ampoules",
      }),
    ).toEqual({ ok: true });
    expect(storedOfTypes(room, ["recordEvent"])[0]?.payload).toEqual({
      catalogueItemId: "adrenaline",
      doseText: "two ampoules",
    });
  });

  it("logs a free note", async () => {
    const room = await openRoom(OPEN);

    expect(await send(room, { type: "recordEvent", text: "Relative arrived" })).toEqual({
      ok: true,
    });
    expect(storedOfTypes(room, ["recordEvent"])[0]?.payload).toEqual({ text: "Relative arrived" });
  });

  it("tells the instructors about the entry with event:logged", async () => {
    const room = await openRoom(OPEN);
    await send(room, { type: "recordEvent", catalogueItemId: "rosc" });

    const logged = (await room.instructor.waitForCount("event:logged", 2)).map((payload) =>
      EventLogEntrySchema.parse(payload),
    );

    expect(logged.at(-1)).toMatchObject({
      type: "recordEvent",
      payload: { catalogueItemId: "rosc" },
    });
  });

  it("keeps the time that is stated and logs the time of the command as the session time", async () => {
    const room = await openRoom(OPEN);
    room.harness.clock.advanceBy(60_000);

    await send(room, { type: "recordEvent", catalogueItemId: "rosc", occurredAtMs: 45_000 });

    expect(storedOfTypes(room, ["recordEvent"])[0]).toMatchObject({
      sessionTimeMs: 60_000,
      payload: { occurredAtMs: 45_000 },
    });
  });

  it("accepts every item of the built-in catalogue that needs no text", async () => {
    const room = await openRoom(OPEN);

    for (const catalogueItemId of [
      "ems-called",
      "ems-arrived",
      "intubation",
      "pulse-check",
      "cpr-ended",
    ]) {
      expect(await send(room, { type: "recordEvent", catalogueItemId })).toEqual({ ok: true });
    }
    expect(storedOfTypes(room, ["recordEvent"])).toHaveLength(5);
  });
});

describe("recordEvent: refusals", () => {
  it("refuses an unknown catalogue item with notFound and logs nothing", async () => {
    const room = await openRoom(OPEN);
    const before = storedEntries(room).length;

    expect(await send(room, { type: "recordEvent", catalogueItemId: "heparin" })).toMatchObject({
      ok: false,
      error: "notFound",
    });
    expect(storedEntries(room)).toHaveLength(before);
  });

  it("refuses a route for an item that lists none and a route the item does not list", async () => {
    const room = await openRoom(OPEN);

    expect(
      await send(room, { type: "recordEvent", catalogueItemId: "intubation", route: "iv" }),
    ).toMatchObject(REFUSED_INVALID);
    expect(
      await send(room, { type: "recordEvent", catalogueItemId: "adrenaline", route: "io" }),
    ).toEqual({
      ok: true,
    });
    expect(storedOfTypes(room, ["recordEvent"])).toHaveLength(1);
  });

  it("records adrenaline 0.5 mg i.m. and refuses i.m. for a drug that is given i.v. only", async () => {
    const room = await openRoom(OPEN);

    expect(
      await send(room, {
        type: "recordEvent",
        catalogueItemId: "adrenaline",
        doseText: "0.5 mg",
        route: "im",
      }),
    ).toEqual({ ok: true });
    expect(
      await send(room, { type: "recordEvent", catalogueItemId: "amiodarone", route: "im" }),
    ).toMatchObject(REFUSED_INVALID);
    expect(
      await send(room, {
        type: "recordEvent",
        catalogueItemId: "other-drug",
        text: "Naloxone",
        route: "in",
      }),
    ).toEqual({ ok: true });
    expect(storedOfTypes(room, ["recordEvent"])).toHaveLength(2);
  });

  it("refuses a route that is not iv, io, im or in", async () => {
    const room = await openRoom(OPEN);

    expect(
      await send(room, { type: "recordEvent", catalogueItemId: "adrenaline", route: "oral" }),
    ).toMatchObject(REFUSED_INVALID);
  });

  it("refuses a free-text item without a text and accepts it with one", async () => {
    const room = await openRoom(OPEN);

    expect(await send(room, { type: "recordEvent", catalogueItemId: "other-drug" })).toMatchObject(
      REFUSED_INVALID,
    );
    expect(
      await send(room, { type: "recordEvent", catalogueItemId: "other-drug", text: "Heparin" }),
    ).toEqual({ ok: true });
    expect(storedOfTypes(room, ["recordEvent"])).toHaveLength(1);
  });

  it("refuses a time after the session time and accepts the session time itself", async () => {
    const room = await openRoom(OPEN);
    room.harness.clock.advanceBy(10_000);

    expect(
      await send(room, { type: "recordEvent", catalogueItemId: "rosc", occurredAtMs: 10_001 }),
    ).toMatchObject(REFUSED_INVALID);
    expect(
      await send(room, { type: "recordEvent", catalogueItemId: "rosc", occurredAtMs: 10_000 }),
    ).toEqual({ ok: true });
  });

  it("refuses a time before the run started, but any earlier time before it starts", async () => {
    const room = await openRoom(OPEN);
    room.harness.clock.advanceBy(10_000);
    expect(await send(room, { type: "recordEvent", text: "before", occurredAtMs: 1000 })).toEqual({
      ok: true,
    });

    await send(room, { type: "startRun" });
    room.harness.clock.advanceBy(10_000);

    expect(await send(room, { type: "recordEvent", text: "x", occurredAtMs: 9999 })).toMatchObject(
      REFUSED_INVALID,
    );
    expect(await send(room, { type: "recordEvent", text: "y", occurredAtMs: 10_000 })).toEqual({
      ok: true,
    });
    expect(storedOfTypes(room, ["recordEvent"])).toHaveLength(2);
  });

  it("refuses fields the protocol does not allow", async () => {
    const room = await openRoom(OPEN);
    const refused = [
      { type: "recordEvent" },
      { type: "recordEvent", doseText: "1 mg" },
      { type: "recordEvent", text: "x", route: "iv" },
      { type: "recordEvent", catalogueItemId: "Adrenaline" },
      { type: "recordEvent", catalogueItemId: "adrenaline", doseText: "" },
      { type: "recordEvent", catalogueItemId: "adrenaline", doseText: "x".repeat(41) },
      { type: "recordEvent", text: "" },
      { type: "recordEvent", text: "x".repeat(501) },
      { type: "recordEvent", text: "x", occurredAtMs: -1 },
      { type: "recordEvent", text: "x", extra: true },
    ];

    for (const command of refused) {
      expect(await send(room, command)).toMatchObject(REFUSED_INVALID);
    }
    expect(storedOfTypes(room, ["recordEvent"])).toHaveLength(0);
  });

  it("does not count a refused entry as activity of the session", async () => {
    const room = await openRoom(OPEN);
    const before = room.harness.storage.sessions.findById(room.session.sessionId)?.lastActivityAt;
    room.harness.clock.advanceBy(60_000);

    await send(room, { type: "recordEvent", catalogueItemId: "heparin" });

    expect(room.harness.storage.sessions.findById(room.session.sessionId)?.lastActivityAt).toBe(
      before,
    );
  });
});

describe("the run record is the instructor's", () => {
  const COMMANDS = [
    { type: "recordEvent", text: "x" },
    { type: "amendEvent", targetSeq: 1, text: "x" },
    { type: "retractEvent", targetSeq: 1 },
    { type: "annotateEvent", targetSeq: 1, text: "x" },
    { type: "selectChecklist", checklistId: "scenario:als-adult:v1" },
    { type: "markCriterion", criterionId: "head-tilt", mark: "met" },
    { type: "setCategoryNote", categoryId: "airway", text: "x" },
  ] as const;

  it.each(COMMANDS)("a device cannot send $type as an instructor command", async (command) => {
    const room = await openRoom(OPEN);
    const device = await room.harness.joinDevice(room.session, FIRST_CLIENT_ID);
    const before = storedEntries(room).length;

    expect(await device.request("instructor:command", command)).toMatchObject({
      ok: false,
      error: "unauthorized",
    });
    expect(storedEntries(room)).toHaveLength(before);
  });

  it.each(COMMANDS)("a device cannot log $type with device:event", async (command) => {
    const room = await openRoom(OPEN);
    const device = await room.harness.joinDevice(room.session, FIRST_CLIENT_ID);
    const before = storedEntries(room).length;
    const { type, ...payload } = command;
    const entry = { seq: 0, sessionTimeMs: 10, source: "device", type, payload };

    expect(await device.request("device:event", entry)).toMatchObject({
      ok: false,
      error: "unauthorized",
    });
    expect(await device.request("device:event", { ...entry, source: "instructor" })).toMatchObject({
      ok: false,
      error: "unauthorized",
    });
    expect(storedEntries(room)).toHaveLength(before);
  });

  it("a device cannot send a run record command as a device action", async () => {
    const room = await openRoom(OPEN);
    const device = await room.harness.joinDevice(room.session, FIRST_CLIENT_ID);

    expect(await device.request("device:action", { type: "recordEvent", text: "x" })).toMatchObject(
      REFUSED_INVALID,
    );
  });
});
