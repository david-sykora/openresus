import { describe, expect, it } from "vitest";

import { DEVICE_ACTION_LIMITS, deviceActionLimitsOf } from "../../device-action-limits.js";
import { ALLOWED_DEVICE_ACTIONS, PacingChangedPayloadSchema } from "../../device-action.js";
import { DeviceStatusEnvelopeSchema } from "../../device-status.js";
import { monitorStatusViewOf } from "../../monitor-status-view.js";
import { MonitorD3StatusSchema } from "./index.js";

const INSTANCE_ID = "323e4567-e89b-42d3-a456-426614174077";

/** A powered status of a MonitorD3 in Pacer mode with a pacer part. */
function statusWith(pacer: Record<string, unknown>): Record<string, unknown> {
  return {
    powered: true,
    setupProfileId: "factory",
    batteries: { slot1: 100 },
    mains: true,
    mode: "pacer",
    pacer,
  };
}

/** The pacer part of a status as a MonitorD3 reports it while pacing. */
const PACING = { on: true, rateBpm: 70, currentMa: 30, mode: "demand", paused: false };

describe("MonitorD3 pacing in the protocol", () => {
  it("D3-PAC-056 DEVICE_ACTION_LIMITS of monitor-d3 has the pacing rate 30..210 ppm and the current 0..200 mA", () => {
    expect(DEVICE_ACTION_LIMITS["monitor-d3"].pacingRateBpm).toEqual({ min: 30, max: 210 });
    expect(DEVICE_ACTION_LIMITS["monitor-d3"].pacingCurrentMa).toEqual({ min: 0, max: 200 });
    expect(deviceActionLimitsOf("monitor-d3")).toBe(DEVICE_ACTION_LIMITS["monitor-d3"]);
  });

  it("D3-PAC-056 pacingChanged is an allowed action of monitor-d3", () => {
    expect(ALLOWED_DEVICE_ACTIONS["monitor-d3"]).toContain("pacingChanged");
  });

  it("D3-PAC-056 D3-PAC-054 the pacingChanged payload of the device is valid: demand or nonDemand, paused with quarterRate, no overdrive", () => {
    const base = { on: true, rateBpm: 70, currentMa: 30, mode: "demand", paused: false, at: 1000 };
    expect(PacingChangedPayloadSchema.safeParse(base).success).toBe(true);
    expect(
      PacingChangedPayloadSchema.safeParse({
        ...base,
        mode: "nonDemand",
        paused: true,
        pauseKind: "quarterRate",
      }).success,
    ).toBe(true);
    expect(PacingChangedPayloadSchema.safeParse({ ...base, currentMa: 0 }).success).toBe(true);
  });

  it("D3-PAC-056 the status view pacer reports on, rateBpm, currentMa, demand, paused and pauseKind", () => {
    const stopped = { ...PACING, on: false };
    const held = { ...PACING, paused: true, pauseKind: "quarterRate" };
    for (const [pacer, expected] of [
      [stopped, { on: false, rateBpm: 70, currentMa: 30, demand: true, paused: false }],
      [PACING, { on: true, rateBpm: 70, currentMa: 30, demand: true, paused: false }],
      [
        { ...PACING, mode: "fixed" },
        { on: true, rateBpm: 70, currentMa: 30, demand: false, paused: false },
      ],
      [
        held,
        {
          on: true,
          rateBpm: 70,
          currentMa: 30,
          demand: true,
          paused: true,
          pauseKind: "quarterRate",
        },
      ],
    ] as const) {
      const envelope = DeviceStatusEnvelopeSchema.parse({
        deviceInstanceId: INSTANCE_ID,
        deviceId: "monitor-d3",
        status: statusWith(pacer),
      });
      const view = monitorStatusViewOf(envelope);
      expect(view.pacer).toEqual(expected);
    }
  });

  it("D3-PAC-056 the status accepts the limits of the rate and the output and refuses values outside them or a pause kind other than quarterRate", () => {
    const accepts = (pacer: Record<string, unknown>): boolean =>
      MonitorD3StatusSchema.safeParse(statusWith(pacer)).success;
    expect(accepts({ ...PACING, rateBpm: 30, currentMa: 0 })).toBe(true);
    expect(accepts({ ...PACING, rateBpm: 210, currentMa: 200 })).toBe(true);
    expect(accepts({ ...PACING, rateBpm: 29 })).toBe(false);
    expect(accepts({ ...PACING, rateBpm: 211 })).toBe(false);
    expect(accepts({ ...PACING, currentMa: 201 })).toBe(false);
    expect(accepts({ ...PACING, currentMa: -1 })).toBe(false);
    expect(accepts({ ...PACING, mode: "overdrive" })).toBe(false);
    expect(accepts({ ...PACING, paused: true, pauseKind: "stopped" })).toBe(false);
  });
});
