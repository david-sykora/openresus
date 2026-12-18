import { describe, expect, it } from "vitest";

import { DEVICE_ACTION_LIMITS, deviceActionLimitsOf } from "./device-action-limits.js";
import {
  ALLOWED_DEVICE_ACTIONS,
  MAX_PACING_RATE_PPM,
  MIN_PACING_RATE_PPM,
} from "./device-action.js";
import { DEVICE_KINDS, deviceKindOf } from "./device-kind.js";
import { C3_ENERGIES_J } from "./devices/monitor-c3/setup-values.js";
import {
  D3_ENERGIES_J,
  MONITOR_D3_MAX_PACING_CURRENT_MA,
  MONITOR_D3_MAX_PACING_RATE_PPM,
  MONITOR_D3_MIN_PACING_RATE_PPM,
} from "./devices/monitor-d3/setup-values.js";
import {
  G1_ENERGIES_J,
  MONITOR_G1_MAX_PACING_CURRENT_MA,
  MONITOR_G1_MAX_PACING_RATE_PPM,
  MONITOR_G1_MIN_PACING_RATE_PPM,
} from "./devices/monitor-g1/setup-values.js";
import { SELECTABLE_ENERGIES_J } from "./devices/monitor-l15/setup-values.js";
import { DeviceIdSchema } from "./identifiers.js";

describe("DEVICE_ACTION_LIMITS", () => {
  it("CP-06 has an entry for every device id", () => {
    expect(Object.keys(DEVICE_ACTION_LIMITS).sort()).toEqual([...DeviceIdSchema.options].sort());
  });

  it("CP-06 gives MonitorL15 the rates 40 to 170, currents 0 to 200 mA and its energy list", () => {
    expect(DEVICE_ACTION_LIMITS["monitor-l15"]).toEqual({
      pacingRateBpm: { min: 40, max: 170 },
      pacingCurrentMa: { min: 0, max: 200 },
      shockEnergiesJ: SELECTABLE_ENERGIES_J,
    });
  });

  it("CP-06 gives MonitorC3 the rates 30 to 300, currents 0 to 150 mA and its energy list", () => {
    expect(DEVICE_ACTION_LIMITS["monitor-c3"]).toEqual({
      pacingRateBpm: { min: 30, max: 300 },
      pacingCurrentMa: { min: 0, max: 150 },
      shockEnergiesJ: C3_ENERGIES_J,
    });
  });

  it("PR-04 gives MonitorB8 no range at all: it sends no action a range limits", () => {
    expect(DEVICE_ACTION_LIMITS["monitor-b8"]).toEqual({
      pacingRateBpm: null,
      pacingCurrentMa: null,
      shockEnergiesJ: null,
    });
  });

  it("PR-04 gives MonitorD3 the rates 30 to 210, currents 0 to 200 mA and the 21 energies of MD-10", () => {
    expect(DEVICE_ACTION_LIMITS["monitor-d3"]).toEqual({
      pacingRateBpm: { min: 30, max: 210 },
      pacingCurrentMa: { min: 0, max: 200 },
      shockEnergiesJ: D3_ENERGIES_J,
    });
    expect(MONITOR_D3_MIN_PACING_RATE_PPM).toBe(30);
    expect(MONITOR_D3_MAX_PACING_RATE_PPM).toBe(210);
    expect(MONITOR_D3_MAX_PACING_CURRENT_MA).toBe(200);
    expect(D3_ENERGIES_J).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30, 50, 70, 100, 150, 170, 200, 300, 360,
    ]);
  });

  it("G1-PLT-020 gives MonitorG1 the rates 30 to 180, currents 0 to 200 mA and the eight energies of its energy list", () => {
    expect(DEVICE_ACTION_LIMITS["monitor-g1"]).toEqual({
      pacingRateBpm: { min: 30, max: 180 },
      pacingCurrentMa: { min: 0, max: 200 },
      shockEnergiesJ: G1_ENERGIES_J,
    });
    expect(MONITOR_G1_MIN_PACING_RATE_PPM).toBe(30);
    expect(MONITOR_G1_MAX_PACING_RATE_PPM).toBe(180);
    expect(MONITOR_G1_MAX_PACING_CURRENT_MA).toBe(200);
    expect(G1_ENERGIES_J).toEqual([50, 75, 100, 120, 150, 170, 200, 360]);
  });

  it("the limits of MonitorG1 are inside the shared protocol ranges", () => {
    const limits = DEVICE_ACTION_LIMITS["monitor-g1"];
    expect(limits.pacingRateBpm?.min).toBeGreaterThanOrEqual(MIN_PACING_RATE_PPM);
    expect(limits.pacingRateBpm?.max).toBeLessThanOrEqual(MAX_PACING_RATE_PPM);
  });

  it("PR-04 only MonitorD3 lists 1 J: the other models still refuse it", () => {
    const withOneJoule = DeviceIdSchema.options.filter((deviceId) => {
      const { [deviceId]: limits } = DEVICE_ACTION_LIMITS;
      return limits.shockEnergiesJ?.includes(1) === true;
    });
    expect(withOneJoule).toEqual(["monitor-d3"]);
  });

  it("CP-06 the shared pacing rate limits are the union of the models that pace", () => {
    const rates = Object.values(DEVICE_ACTION_LIMITS).flatMap((entry) =>
      entry.pacingRateBpm === null ? [] : [entry.pacingRateBpm],
    );
    expect(MIN_PACING_RATE_PPM).toBe(Math.min(...rates.map((range) => range.min)));
    expect(MAX_PACING_RATE_PPM).toBe(Math.max(...rates.map((range) => range.max)));
  });

  it("PR-04 the ranges are set exactly for the models whose actions include them", () => {
    for (const deviceId of DeviceIdSchema.options) {
      const { [deviceId]: allowed } = ALLOWED_DEVICE_ACTIONS;
      const { [deviceId]: limits } = DEVICE_ACTION_LIMITS;
      const paces = allowed.includes("pacingChanged");
      const shocks = allowed.includes("defibrillate");
      expect([deviceId, limits.pacingRateBpm !== null]).toEqual([deviceId, paces]);
      expect([deviceId, limits.pacingCurrentMa !== null]).toEqual([deviceId, paces]);
      expect([deviceId, limits.shockEnergiesJ !== null]).toEqual([deviceId, shocks]);
    }
  });

  it("CP-06 looks a model up by a text and finds nothing for an unknown one", () => {
    expect(deviceActionLimitsOf("monitor-c3")).toBe(DEVICE_ACTION_LIMITS["monitor-c3"]);
    expect(deviceActionLimitsOf("monitor-x9")).toBeUndefined();
    expect(deviceActionLimitsOf("constructor")).toBeUndefined();
  });
});

describe("DEVICE_KINDS", () => {
  it("has an entry for every device id and every model is a monitor", () => {
    expect(Object.keys(DEVICE_KINDS).sort()).toEqual([...DeviceIdSchema.options].sort());
    expect(DEVICE_KINDS).toEqual({
      "monitor-l15": "monitor",
      "monitor-c3": "monitor",
      "monitor-b8": "monitor",
      "monitor-d3": "monitor",
      "monitor-g1": "monitor",
    });
  });

  it("PR-03 MonitorB8 is a monitor", () => {
    expect(deviceKindOf("monitor-b8")).toBe("monitor");
  });

  it("PR-03 MonitorD3 is a monitor", () => {
    expect(deviceKindOf("monitor-d3")).toBe("monitor");
  });

  it("MonitorG1 is a monitor", () => {
    expect(deviceKindOf("monitor-g1")).toBe("monitor");
  });

  it("looks the kind up by a text and finds nothing for an unknown model", () => {
    expect(deviceKindOf("monitor-c3")).toBe("monitor");
    expect(deviceKindOf("monitor-x9")).toBeUndefined();
    expect(deviceKindOf("toString")).toBeUndefined();
  });
});
