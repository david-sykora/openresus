import { describe, expect, it } from "vitest";

import { MONITOR_CAPABILITIES, SessionStateSchema } from "@openresus/protocol";
import type { DeviceId, MonitorCapabilities, SessionState } from "@openresus/protocol";

import { sessionStateWire } from "../../session/fixtures.test-support.js";
import { modelCapabilities, sessionCapabilities } from "./session-capabilities.js";

const NOTHING: MonitorCapabilities = {
  shock: false,
  pacing: false,
  sync: false,
  analysis: false,
  metronome: false,
  therapyCable: false,
  batteries: false,
};

const EVERYTHING: MonitorCapabilities = {
  shock: true,
  pacing: true,
  sync: true,
  analysis: true,
  metronome: true,
  therapyCable: true,
  batteries: true,
};

function device(deviceId: DeviceId, index: number): Readonly<Record<string, unknown>> {
  return {
    deviceInstanceId: `0000000${String(index)}-0000-4000-8000-000000000000`,
    deviceId,
    connected: true,
    label: null,
    setupProfileId: null,
  };
}

function stateOf(devices: readonly DeviceId[] = []): SessionState {
  return SessionStateSchema.parse(sessionStateWire({ devices: devices.map(device) }));
}

describe("modelCapabilities (NT-01)", () => {
  it("NT-01 reads the protocol table for each model", () => {
    expect(modelCapabilities("monitor-l15")).toEqual(MONITOR_CAPABILITIES["monitor-l15"]);
    expect(modelCapabilities("monitor-c3")).toEqual(MONITOR_CAPABILITIES["monitor-c3"]);
    expect(modelCapabilities("monitor-b8")).toEqual(NOTHING);
  });

  it("MP-11 counts a missing model as the union of all models, so nothing disappears while loading", () => {
    expect(modelCapabilities(undefined)).toEqual(EVERYTHING);
  });

  it("MP-11 counts an unknown model as the union of all models", () => {
    expect(modelCapabilities("monitor-x9")).toEqual(EVERYTHING);
  });
});

describe("sessionCapabilities (NT-01, MP-11)", () => {
  it("MP-11 a session with no listed device has every capability of the union of all models", () => {
    expect(sessionCapabilities(stateOf())).toEqual(EVERYTHING);
  });

  it("MP-11 before the session state is known it is the same union", () => {
    expect(sessionCapabilities(undefined)).toEqual(EVERYTHING);
  });

  it("MP-11 a session with only a MonitorB8 joined hides the therapy parts", () => {
    expect(sessionCapabilities(stateOf(["monitor-b8"]))).toEqual(NOTHING);
    expect(sessionCapabilities(stateOf(["monitor-b8", "monitor-b8"]))).toEqual(NOTHING);
  });

  it("MP-11 a MonitorB8 and a MonitorL15 together have every capability", () => {
    expect(sessionCapabilities(stateOf(["monitor-b8", "monitor-l15"]))).toEqual(EVERYTHING);
    expect(sessionCapabilities(stateOf(["monitor-l15", "monitor-b8"]))).toEqual(EVERYTHING);
  });

  it.each(["monitor-l15", "monitor-c3", "monitor-d3"] as const)(
    "NT-01 FD-10 MP-11 %s alone has every capability",
    (model) => {
      expect(sessionCapabilities(stateOf([model]))).toEqual(EVERYTHING);
    },
  );

  it("MP-11 a flag is set when any listed model has it, and no other", () => {
    const state = SessionStateSchema.parse(
      sessionStateWire({
        devices: [device("monitor-b8", 1)],
      }),
    );

    expect(sessionCapabilities(state).shock).toBe(false);
    expect(sessionCapabilities(state).metronome).toBe(false);
  });
});
