import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import {
  DeviceConditionsEnvelopeSchema,
  DeviceInstanceIdSchema,
  SetupProfileIdSchema,
  monitorStatusViewOf,
} from "@openresus/protocol";
import type {
  DeviceConditionsEnvelope,
  MonitorStatusView,
  SessionDevice,
} from "@openresus/protocol";

import { monitorChipOf } from "./monitor-chip-model.js";

import type { MonitorChipInput } from "./monitor-chip-model.js";

const { t } = createTranslator({ locale: "en", catalogues });
const { t: tCs } = createTranslator({ locale: "cs", catalogues });
const { t: tUk } = createTranslator({ locale: "uk", catalogues });

const FIRST: SessionDevice = {
  deviceInstanceId: DeviceInstanceIdSchema.parse("123e4567-e89b-42d3-a456-426614174002"),
  deviceId: "monitor-l15",
  connected: true,
  label: null,
  setupProfileId: null,
};

const SECOND: SessionDevice = {
  ...FIRST,
  deviceInstanceId: DeviceInstanceIdSchema.parse("223e4567-e89b-42d3-a456-426614174002"),
  deviceId: "monitor-c3",
};

const THIRD: SessionDevice = {
  ...FIRST,
  deviceInstanceId: DeviceInstanceIdSchema.parse("323e4567-e89b-42d3-a456-426614174002"),
  deviceId: "monitor-b8",
};

/** A status of the first device that is on or off. */
function status(powered: boolean): MonitorStatusView {
  return monitorStatusViewOf({
    deviceInstanceId: FIRST.deviceInstanceId,
    deviceId: "monitor-l15",
    status: { powered, setupProfileId: SetupProfileIdSchema.parse("factory") },
  });
}

/** The conditions of the first device with a therapy cable that is connected or not. */
function cable(connected: boolean): DeviceConditionsEnvelope {
  return DeviceConditionsEnvelopeSchema.parse({
    deviceInstanceId: FIRST.deviceInstanceId,
    deviceId: "monitor-l15",
    conditions: { therapyCable: connected },
  });
}

function input(overrides: Partial<MonitorChipInput> = {}): MonitorChipInput {
  return {
    t,
    devices: [FIRST],
    controlled: FIRST,
    controlledName: "MonitorL15",
    status: status(true),
    conditions: [],
    compact: false,
    ...overrides,
  };
}

describe("MX-72 the monitor chip", () => {
  it("MX-72 says '<name> · on' with an ok dot and no border for a connected monitor that is on", () => {
    expect(monitorChipOf(input())).toEqual({
      label: "MonitorL15 · on",
      name: "Monitor: MonitorL15 · on",
      tone: "ok",
      attention: false,
    });
  });

  it("MX-72 says '<name> · off' with a neutral dot for a connected monitor that is off", () => {
    expect(monitorChipOf(input({ status: status(false) }))).toMatchObject({
      label: "MonitorL15 · off",
      tone: "neutral",
      attention: false,
    });
  });

  it("MX-72 says '<name> · connected' with a neutral dot until the monitor has reported a status", () => {
    expect(monitorChipOf(input({ status: undefined }))).toMatchObject({
      label: "MonitorL15 · connected",
      tone: "neutral",
      attention: false,
    });
  });

  it("MX-72 says '<name> · disconnected' with the danger border and the danger dot for a disconnected monitor", () => {
    expect(
      monitorChipOf(input({ controlled: { ...FIRST, connected: false }, status: status(true) })),
    ).toEqual({
      label: "MonitorL15 · disconnected",
      name: "Monitor: MonitorL15 · disconnected",
      tone: "danger",
      attention: true,
    });
  });

  it("MX-72 puts the danger border and the danger dot on a connected monitor whose therapy cable is faulty, and not on one whose cable is fine or unreported", () => {
    expect(monitorChipOf(input({ conditions: [cable(false)] }))).toMatchObject({
      label: "MonitorL15 · on",
      tone: "danger",
      attention: true,
    });
    expect(monitorChipOf(input({ conditions: [cable(true)] }))).toMatchObject({
      tone: "ok",
      attention: false,
    });
    expect(monitorChipOf(input({ conditions: [] }))).toMatchObject({ attention: false });
  });

  it.each([
    [0, [FIRST], "MonitorL15 · on"],
    [1, [FIRST, SECOND], "MonitorL15 · on · +1"],
    [2, [FIRST, SECOND, THIRD], "MonitorL15 · on · +2"],
  ])("MX-72 shows ' · +N' for the other monitors: %d others", (_others, devices, label) => {
    expect(monitorChipOf(input({ devices })).label).toBe(label);
  });

  it("MX-72 counts the other monitors from the devices, whichever one is controlled", () => {
    expect(
      monitorChipOf(
        input({ devices: [FIRST, SECOND], controlled: SECOND, controlledName: "MonitorC3" }),
      ).label,
    ).toBe("MonitorC3 · on · +1");
  });

  it("MX-72 reads 'No monitor' with the danger border and dot while the session has no device, as controlledNeedsAttention says", () => {
    expect(monitorChipOf(input({ devices: [], controlled: undefined, status: undefined }))).toEqual(
      { label: "No monitor", name: "No monitor", tone: "danger", attention: true },
    );
  });

  it("MX-72 reads 'Monitor' below 700 px with the same dot, border and full accessible name, also without a device", () => {
    expect(
      monitorChipOf(
        input({
          devices: [FIRST, SECOND],
          controlled: { ...FIRST, connected: false },
          compact: true,
        }),
      ),
    ).toEqual({
      label: "Monitor",
      name: "Monitor: MonitorL15 · disconnected · +1",
      tone: "danger",
      attention: true,
    });
    expect(
      monitorChipOf(input({ devices: [], controlled: undefined, compact: true })),
    ).toMatchObject({ label: "Monitor", name: "No monitor", tone: "danger", attention: true });
  });

  it("MX-72 has the Czech and Ukrainian words of the states", () => {
    expect(monitorChipOf(input({ t: tCs })).label).toBe("MonitorL15 · zapnutý");
    expect(monitorChipOf(input({ t: tCs, status: status(false) })).label).toBe(
      "MonitorL15 · vypnutý",
    );
    expect(monitorChipOf(input({ t: tCs, controlled: { ...FIRST, connected: false } })).label).toBe(
      "MonitorL15 · odpojeno",
    );
    expect(monitorChipOf(input({ t: tCs, devices: [], controlled: undefined })).label).toBe(
      "Žádný monitor",
    );
    expect(monitorChipOf(input({ t: tCs, compact: true })).label).toBe("Monitor");
    expect(monitorChipOf(input({ t: tUk })).label).toBe("MonitorL15 · увімкнений");
    expect(monitorChipOf(input({ t: tUk, devices: [FIRST, SECOND] })).label).toBe(
      "MonitorL15 · увімкнений · +1",
    );
    expect(monitorChipOf(input({ t: tUk, devices: [], controlled: undefined })).label).toBe(
      "Немає монітора",
    );
  });
});
