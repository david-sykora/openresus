import { describe, expect, it } from "vitest";

import { CONDITIONS_VIEWS } from "./conditions-view.js";
import { ALLOWED_DEVICE_ACTIONS } from "./device-action.js";
import { MONITOR_CAPABILITIES, hasTherapy, monitorCapabilitiesOf } from "./device-capabilities.js";
import { DEVICE_CONDITION_SCHEMAS } from "./device-conditions.js";
import { DeviceIdSchema } from "./identifiers.js";

import type { MonitorCapabilities } from "./device-capabilities.js";
import type { DeviceId } from "./identifiers.js";

/** The capabilities a model's registries imply (ADR 0023 decision 1). */
function derivedCapabilities(deviceId: DeviceId): MonitorCapabilities {
  const { [deviceId]: allowed } = ALLOWED_DEVICE_ACTIONS;
  const { [deviceId]: conditions } = DEVICE_CONDITION_SCHEMAS;
  const { [deviceId]: view } = CONDITIONS_VIEWS;
  return {
    shock: allowed.includes("defibrillate"),
    pacing: allowed.includes("pacingChanged"),
    sync: allowed.includes("syncChanged"),
    analysis: allowed.includes("analysisStarted") && allowed.includes("analysisDecided"),
    metronome: allowed.includes("cprMetronome"),
    therapyCable: "therapyCable" in conditions.shape,
    batteries: view.batterySlots.length > 0,
  };
}

describe("MONITOR_CAPABILITIES", () => {
  it("PR-10 has an entry for every device model", () => {
    expect(Object.keys(MONITOR_CAPABILITIES).sort()).toEqual([...DeviceIdSchema.options].sort());
  });

  it.each(DeviceIdSchema.options)(
    "PR-10 the flags of %s equal what the registries enforce (drift test, ADR 0023)",
    (deviceId) => {
      const { [deviceId]: capabilities } = MONITOR_CAPABILITIES;
      expect(capabilities).toEqual(derivedCapabilities(deviceId));
    },
  );

  it("PR-10 gives MonitorL15, MonitorC3 and MonitorD3 every capability", () => {
    for (const capabilities of [
      MONITOR_CAPABILITIES["monitor-l15"],
      MONITOR_CAPABILITIES["monitor-c3"],
      MONITOR_CAPABILITIES["monitor-d3"],
    ]) {
      expect(Object.values(capabilities).every((flag) => flag === true)).toBe(true);
    }
  });

  it("G1-PLT-060 gives MonitorG1 shock, pacing and sync and nothing else", () => {
    expect(MONITOR_CAPABILITIES["monitor-g1"]).toEqual({
      shock: true,
      pacing: true,
      sync: true,
      analysis: false,
      metronome: false,
      therapyCable: false,
      batteries: false,
    });
    expect(hasTherapy(MONITOR_CAPABILITIES["monitor-g1"])).toBe(true);
    expect(monitorCapabilitiesOf("monitor-g1")).toBe(MONITOR_CAPABILITIES["monitor-g1"]);
  });

  it("PR-10 gives MonitorB8 no capability", () => {
    expect(Object.values(MONITOR_CAPABILITIES["monitor-b8"]).some((flag) => flag === true)).toBe(
      false,
    );
  });

  it("PR-10 the drift check notices a flag that disagrees with the registries", () => {
    const wrong: MonitorCapabilities = { ...MONITOR_CAPABILITIES["monitor-b8"], shock: true };
    expect(wrong).not.toEqual(derivedCapabilities("monitor-b8"));
  });
});

describe("monitorCapabilitiesOf", () => {
  it("PR-10 looks a model up by a text and finds nothing for an unknown one", () => {
    expect(monitorCapabilitiesOf("monitor-b8")).toBe(MONITOR_CAPABILITIES["monitor-b8"]);
    expect(monitorCapabilitiesOf("monitor-x9")).toBeUndefined();
    expect(monitorCapabilitiesOf("constructor")).toBeUndefined();
  });
});

describe("hasTherapy", () => {
  const none = MONITOR_CAPABILITIES["monitor-b8"];

  it("PR-10 is true when the model can shock or pace", () => {
    expect(hasTherapy(MONITOR_CAPABILITIES["monitor-l15"])).toBe(true);
    expect(hasTherapy({ ...none, shock: true })).toBe(true);
    expect(hasTherapy({ ...none, pacing: true })).toBe(true);
  });

  it("PR-10 is false for a model that neither shocks nor paces, whatever else it has", () => {
    expect(hasTherapy(none)).toBe(false);
    expect(
      hasTherapy({ ...none, sync: true, analysis: true, metronome: true, batteries: true }),
    ).toBe(false);
  });
});
