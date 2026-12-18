import { describe, expect, it } from "vitest";

import { SetupProfileSummarySchema } from "@openresus/protocol";
import type { DeviceId, SetupProfileSummary } from "@openresus/protocol";

import { commonProfiles, modelsOfProfile } from "./use-setup-profiles.js";

import type { ModelProfileList } from "./use-setup-profiles.js";

function profile(id: string, deviceId: DeviceId): SetupProfileSummary {
  return SetupProfileSummarySchema.parse({
    id,
    deviceId,
    builtin: true,
    nameKey: "controlPanel.setupProfiles.builtin.factory",
  });
}

function list(model: DeviceId, ...ids: readonly string[]): ModelProfileList {
  return { model, profiles: ids.map((id) => profile(id, model)) };
}

const LISTS: readonly ModelProfileList[] = [
  list("monitor-l15", "factory", "als-training", "aed-training"),
  list("monitor-b8", "factory", "als-training", "alarm-training"),
  list("monitor-d3", "factory", "als-training", "aed-training"),
];

describe("the profiles of the setup (MP-09)", () => {
  it("MP-09 the common profiles are those every listed model has, in the order of the first list", () => {
    expect(commonProfiles(LISTS).map((entry) => entry.id)).toEqual(["factory", "als-training"]);
  });

  it("MP-09 there is no common profile without a list, and one list is common to itself", () => {
    expect(commonProfiles([])).toEqual([]);
    expect(commonProfiles([LISTS[0] ?? list("monitor-l15")]).map((entry) => entry.id)).toEqual([
      "factory",
      "als-training",
      "aed-training",
    ]);
  });

  it("MP-09 sends a profile to every model that lists it", () => {
    const models: readonly DeviceId[] = ["monitor-l15", "monitor-c3", "monitor-b8", "monitor-d3"];

    expect(modelsOfProfile(models, LISTS, "factory")).toEqual([
      "monitor-l15",
      "monitor-c3",
      "monitor-b8",
      "monitor-d3",
    ]);
    expect(modelsOfProfile(models, LISTS, "alarm-training")).toEqual(["monitor-c3", "monitor-b8"]);
    expect(modelsOfProfile(models, LISTS, "aed-training")).toEqual([
      "monitor-l15",
      "monitor-c3",
      "monitor-d3",
    ]);
  });

  it("MP-09 sends a profile to a model whose list did not load: the server refuses what it does not know", () => {
    expect(modelsOfProfile(["monitor-c3"], [], "factory")).toEqual(["monitor-c3"]);
  });
});
