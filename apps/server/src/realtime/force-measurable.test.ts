import { afterEach, describe, expect, it } from "vitest";

import { openRoom, send, storedOfTypes } from "./run-record-fixtures.test-support.js";

import type { GatewayHarness } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

describe("setFlags forceMeasurable and applyPreset vitalsOnly over the instructor socket", () => {
  it("accepts forceMeasurable for a perfusing rhythm and logs it like every setFlags", async () => {
    const room = await openRoom(OPEN);

    expect(await send(room, { type: "setFlags", flags: { forceMeasurable: true } })).toEqual({
      ok: true,
    });
    expect(await send(room, { type: "setFlags", flags: { forceMeasurable: false } })).toEqual({
      ok: true,
    });

    expect(storedOfTypes(room, ["setFlags"]).map((entry) => entry.payload)).toEqual([
      { flags: { forceMeasurable: true } },
      { flags: { forceMeasurable: false } },
    ]);
  });

  it("refuses forceMeasurable true with conflict for a non-perfusing rhythm and logs nothing", async () => {
    const room = await openRoom(OPEN);
    await send(room, { type: "setRhythm", rhythmId: "vf" });

    expect(await send(room, { type: "setFlags", flags: { forceMeasurable: true } })).toMatchObject({
      ok: false,
      error: "conflict",
    });
    expect(await send(room, { type: "setFlags", flags: { forceMeasurable: false } })).toEqual({
      ok: true,
    });

    expect(storedOfTypes(room, ["setFlags"]).map((entry) => entry.payload)).toEqual([
      { flags: { forceMeasurable: false } },
    ]);
  });

  it("US-01 logs applyPreset with vitalsOnly and refuses it for a preset without vitals", async () => {
    const room = await openRoom(OPEN);

    expect(
      await send(room, {
        type: "applyPreset",
        presetId: "rosc",
        transitionMs: 0,
        vitalsOnly: true,
      }),
    ).toEqual({ ok: true });
    expect(
      await send(room, {
        type: "applyPreset",
        presetId: "worsening",
        transitionMs: 0,
        vitalsOnly: true,
      }),
    ).toMatchObject({ ok: false, error: "invalidPayload" });

    expect(storedOfTypes(room, ["applyPreset"]).map((entry) => entry.payload)).toEqual([
      { presetId: "rosc", transitionMs: 0, vitalsOnly: true },
    ]);
  });
});
