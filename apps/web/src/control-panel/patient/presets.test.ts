import { describe, expect, it } from "vitest";

import { PresetSummarySchema } from "@openresus/protocol";

import { gridPresetsOf, loadPresets, presetById } from "./presets.js";

import type { HttpGet } from "../../services/app-services.js";

const NORMAL = PresetSummarySchema.parse({
  id: "normal",
  labelKey: "physiology.preset.normal",
  vitals: { hr: 80, spo2: 98 },
});
const WORSENING = PresetSummarySchema.parse({
  id: "worsening",
  labelKey: "physiology.preset.worsening",
  vitals: {},
  vitalSteps: { hr: 5 },
});

function respond(status: number, body: unknown): HttpGet {
  return () => Promise.resolve({ status, json: () => Promise.resolve(body) });
}

describe("preset catalogue helpers", () => {
  it("finds a preset by id", () => {
    expect(presetById([NORMAL, WORSENING], "worsening")).toBe(WORSENING);
    expect(presetById([NORMAL], "worsening")).toBeUndefined();
  });

  it("keeps the trend presets out of the states", () => {
    expect(gridPresetsOf([NORMAL, WORSENING])).toEqual([NORMAL]);
  });

  it("loads the presets with their vitals and steps", async () => {
    const body = { presets: [NORMAL, WORSENING] };
    expect(await loadPresets(respond(200, body))).toEqual([NORMAL, WORSENING]);
  });

  it("loads nothing for an error status, an invalid body or a failed request", async () => {
    expect(await loadPresets(respond(500, { presets: [NORMAL] }))).toEqual([]);
    expect(await loadPresets(respond(200, { presets: [{ id: "x" }] }))).toEqual([]);
    expect(await loadPresets(() => Promise.reject(new Error("offline")))).toEqual([]);
  });
});
