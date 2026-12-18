import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { DeviceStatusEnvelopeSchema } from "@openresus/protocol";
import type { DeviceStatusEnvelope } from "@openresus/protocol";

import { TEST_DEVICE_INSTANCE_ID } from "../../session/fixtures.test-support.js";
import {
  reportedBatteryText,
  reportedLevelOf,
  reportedLevelWord,
  reportedMainsText,
  reportedPowerOf,
} from "./reported-power.js";

const { t } = createTranslator({ locale: "en", catalogues });
const OTHER_INSTANCE_ID = "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed";

function l15Status(status: Record<string, unknown>): DeviceStatusEnvelope {
  return DeviceStatusEnvelopeSchema.parse({
    deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
    deviceId: "monitor-l15",
    status: { powered: true, setupProfileId: "factory", ...status },
  });
}

const C3_STATUS = DeviceStatusEnvelopeSchema.parse({
  deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
  deviceId: "monitor-c3",
  status: {
    powered: false,
    setupProfileId: "factory",
    batteries: { slot1: 72.5, slot2: "absent", slot3: 100 },
    mains: false,
  },
});

describe("reportedPowerOf", () => {
  it("DV-04 reads the battery wells a MonitorL15 reports, with no mains", () => {
    const status = l15Status({
      batteries: {
        well1: { kind: "charged", chargePercent: 83.6 },
        well2: { kind: "faulty" },
      },
    });
    expect(reportedPowerOf([status], TEST_DEVICE_INSTANCE_ID)).toEqual({
      batteries: [
        { slot: "well1", level: { kind: "charged", chargePercent: 83.6 } },
        { slot: "well2", level: { kind: "faulty" } },
      ],
    });
  });

  it("DV-04 reads the three slots and mains a MonitorC3 reports, also while it is off", () => {
    expect(reportedPowerOf([C3_STATUS], TEST_DEVICE_INSTANCE_ID)).toEqual({
      batteries: [
        { slot: "slot1", level: { kind: "charged", chargePercent: 72.5 } },
        { slot: "slot2", level: { kind: "absent" } },
        { slot: "slot3", level: { kind: "charged", chargePercent: 100 } },
      ],
      mains: false,
    });
  });

  it.each([true, false])(
    "PR-05 reads no battery slot and mains %s from a MonitorB8, also while it is off",
    (mains) => {
      const status = DeviceStatusEnvelopeSchema.parse({
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        deviceId: "monitor-b8",
        status: { powered: false, setupProfileId: "factory", mains },
      });
      expect(reportedPowerOf([status], TEST_DEVICE_INSTANCE_ID)).toEqual({ batteries: [], mains });
    },
  );

  it("DV-04 reports nothing for a MonitorL15 that is off, another instance or no instance", () => {
    expect(reportedPowerOf([l15Status({ powered: false })], TEST_DEVICE_INSTANCE_ID)).toEqual({
      batteries: [],
    });
    expect(reportedPowerOf([C3_STATUS], OTHER_INSTANCE_ID)).toEqual({ batteries: [] });
    expect(reportedPowerOf([C3_STATUS], undefined)).toEqual({ batteries: [] });
    expect(reportedPowerOf([], TEST_DEVICE_INSTANCE_ID)).toEqual({ batteries: [] });
  });

  it("DV-04 finds the level of a slot by its key and nothing for a slot it does not report", () => {
    const reported = reportedPowerOf([C3_STATUS], TEST_DEVICE_INSTANCE_ID);
    expect(reportedLevelOf(reported, "slot2")).toEqual({ kind: "absent" });
    expect(reportedLevelOf(reported, "well1")).toBeUndefined();
  });
});

describe("reported power texts", () => {
  it("DV-04 shows a charge in whole percent, rounded down, at 0, 100 and in between", () => {
    expect(reportedLevelWord(t, { kind: "charged", chargePercent: 0 })).toBe("0 %");
    expect(reportedLevelWord(t, { kind: "charged", chargePercent: 4.99 })).toBe("4 %");
    expect(reportedLevelWord(t, { kind: "charged", chargePercent: 100 })).toBe("100 %");
  });

  it("DV-04 names a battery that is absent, not recognised or faulty", () => {
    expect(reportedLevelWord(t, { kind: "absent" })).toBe("absent");
    expect(reportedLevelWord(t, { kind: "unrecognised" })).toBe("not recognised");
    expect(reportedLevelWord(t, { kind: "faulty" })).toBe("faulty");
  });

  it("DV-04 says that the device reports the level and the mains state", () => {
    expect(reportedBatteryText(t, { kind: "charged", chargePercent: 83.6 })).toBe(
      "Device reports: 83 %",
    );
    expect(reportedMainsText(t, true)).toBe("Device reports: mains connected");
    expect(reportedMainsText(t, false)).toBe("Device reports: mains disconnected");
  });
});
