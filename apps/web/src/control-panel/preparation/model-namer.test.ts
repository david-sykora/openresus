import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { EventLogEntrySchema, SessionDeviceSchema } from "@openresus/protocol";
import { foldTimeline } from "@openresus/timeline";

import { deviceRegistry } from "../../devices/registry.js";
import { sourceWord } from "../checklist/evidence-text.js";
import { deviceListNames, deviceTitle } from "../shell/device-title.js";
import { modelNamer } from "./default-monitor-model.js";
import { threeSlotMonitorDefinition, twoModelRegistry } from "./fake-registry.test-support.js";

import type { EvidenceContext } from "../checklist/evidence-text.js";

const translator = createTranslator({ locale: "en", catalogues });
const INSTANCE = "323e4567-e89b-42d3-a456-426614174055";

const DEVICE = SessionDeviceSchema.parse({
  deviceInstanceId: INSTANCE,
  deviceId: "monitor-l15",
  connected: true,
  label: null,
  setupProfileId: null,
});

/** The registry in which the model of the device is the fake one, titled "OpenResus". */
const FAKE_REGISTRY = [threeSlotMonitorDefinition()];

describe("naming a device after its own model", () => {
  it("names the model from the titleKey of its own definition", () => {
    expect(modelNamer(translator, deviceRegistry)("monitor-l15")).toBe("MonitorL15");
    expect(modelNamer(translator, FAKE_REGISTRY)("monitor-l15")).toBe("OpenResus");
    expect(modelNamer(translator, twoModelRegistry())("unknown-model")).toBe("unknown-model");
  });

  it("titles a device and lists it with the name of its own model", () => {
    const modelOf = modelNamer(translator, FAKE_REGISTRY);
    expect(deviceTitle(DEVICE, modelOf)).toBe("OpenResus 4055");
    expect(deviceListNames([DEVICE], modelOf).get(INSTANCE)).toBe("OpenResus");
  });

  it("keeps the label of a device and names the others by their model", () => {
    const labelled = SessionDeviceSchema.parse({ ...DEVICE, label: "Sál 2" });
    expect(deviceTitle(labelled, modelNamer(translator, FAKE_REGISTRY))).toBe("Sál 2");
  });

  it("names the device behind an entry of the log after its own model", () => {
    const entry = EventLogEntrySchema.parse({
      seq: 1,
      type: "powerChanged",
      payload: { on: true, at: 100 },
      sessionTimeMs: 100,
      source: "device",
      deviceInstanceId: INSTANCE,
    });
    const [item] = foldTimeline([entry]);
    const context: EvidenceContext = {
      t: translator.t,
      locale: "en",
      startedAtMs: 0,
      devices: [DEVICE],
      modelNameOf: modelNamer(translator, FAKE_REGISTRY),
    };
    expect(item === undefined ? "" : sourceWord(context, item)).toBe("OpenResus 4055");
  });
});
