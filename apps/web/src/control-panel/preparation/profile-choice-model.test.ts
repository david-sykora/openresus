import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { SetupProfileIdSchema, SetupProfileSummarySchema } from "@openresus/protocol";
import type { DeviceId, MonitorStatusView, SetupProfileSummary } from "@openresus/protocol";

import {
  agreedProfileId,
  modelProfileOptions,
  pendingProfileLine,
  sharedProfileOptions,
} from "./profile-choice-model.js";

import type { ModelProfileList } from "./use-setup-profiles.js";

const { t } = createTranslator({ locale: "en", catalogues });
const MODELS: readonly DeviceId[] = ["monitor-l15", "monitor-c3", "monitor-b8", "monitor-d3"];

function profile(id: string, nameKey: string): SetupProfileSummary {
  return SetupProfileSummarySchema.parse({ id, deviceId: "monitor-l15", builtin: true, nameKey });
}

function customProfile(id: string, name: string): SetupProfileSummary {
  return SetupProfileSummarySchema.parse({
    id,
    deviceId: "monitor-l15",
    builtin: false,
    name,
    baseProfileId: "factory",
    updatedAt: 1,
  });
}

const FACTORY = profile("factory", "controlPanel.setupProfiles.builtin.factory");
const ALS = profile("als-training", "controlPanel.setupProfiles.builtin.alsTraining");
const AED = profile("aed-training", "controlPanel.setupProfiles.builtin.aedTraining");

function status(setup: string, pending?: string): MonitorStatusView {
  return {
    powered: true,
    setupProfileId: SetupProfileIdSchema.parse(setup),
    ...(pending === undefined
      ? {}
      : { pendingSetupProfileId: SetupProfileIdSchema.parse(pending) }),
  };
}

describe("SX-79 sharedProfileOptions (SX-43)", () => {
  it("SX-79 SX-43 offers the two built-in profiles until a list has loaded", () => {
    expect(sharedProfileOptions(t, [])).toEqual([
      { value: "factory", label: "Factory" },
      { value: "als-training", label: "ALS training" },
    ]);
  });

  it("SX-79 SX-43 offers the profiles every loaded model has, in the order of the first list", () => {
    const lists: readonly ModelProfileList[] = [
      { model: "monitor-l15", profiles: [FACTORY, AED, ALS] },
      { model: "monitor-b8", profiles: [FACTORY, ALS] },
    ];
    expect(sharedProfileOptions(t, lists).map((option) => option.value)).toEqual([
      "factory",
      "als-training",
    ]);
  });
});

describe("SX-79 agreedProfileId (SX-43)", () => {
  it("SX-79 SX-43 is the profile every model has as its default", () => {
    const defaults = Object.fromEntries(MODELS.map((model) => [model, "als-training"]));
    expect(agreedProfileId(defaults, MODELS)).toBe("als-training");
  });

  it("SX-79 SX-43 counts a model without a default as factory, so the models differ from an ALS default and agree on none", () => {
    expect(agreedProfileId({ "monitor-l15": "als-training" }, MODELS)).toBeUndefined();
    expect(agreedProfileId({}, MODELS)).toBe("factory");
    expect(agreedProfileId(undefined, MODELS)).toBe("factory");
  });

  it("SX-79 SX-43 is undefined while one model has another default, and for no model at all", () => {
    const defaults = Object.fromEntries(MODELS.map((model) => [model, "als-training"]));
    expect(
      agreedProfileId({ ...defaults, "monitor-b8": "alarm-training" }, MODELS),
    ).toBeUndefined();
    expect(agreedProfileId(defaults, [])).toBeUndefined();
  });
});

describe("SX-79 modelProfileOptions (SX-44)", () => {
  it("SX-79 SX-44 lists the profiles of the model in list order, built-in and custom", () => {
    const custom = customProfile("custom-1", "My profile");
    expect(modelProfileOptions(t, [FACTORY, custom, ALS], "als-training")).toEqual([
      { value: "factory", label: "Factory" },
      { value: "custom-1", label: "My profile" },
      { value: "als-training", label: "ALS training" },
    ]);
  });

  it("SX-79 SX-44 keeps a default that the list lacks in front, under its own name", () => {
    expect(
      modelProfileOptions(t, [FACTORY, ALS], "als-training").map((option) => option.value),
    ).toEqual(["factory", "als-training"]);
    expect(modelProfileOptions(t, [FACTORY], "gone-1")).toEqual([
      { value: "gone-1", label: "gone-1" },
      { value: "factory", label: "Factory" },
    ]);
  });
});

describe("SX-79 pendingProfileLine (SX-44, ST-08)", () => {
  it("SX-79 SX-44 says the active profile and the pending one", () => {
    expect(pendingProfileLine(t, status("factory", "als-training"), [FACTORY, ALS])).toBe(
      "Factory · after power-on ALS training",
    );
  });

  it("SX-79 SX-44 says nothing without a status, without a pending profile or when the pending one is the active one", () => {
    expect(pendingProfileLine(t, undefined, [FACTORY, ALS])).toBeUndefined();
    expect(pendingProfileLine(t, status("factory"), [FACTORY, ALS])).toBeUndefined();
    expect(pendingProfileLine(t, status("factory", "factory"), [FACTORY, ALS])).toBeUndefined();
  });
});
