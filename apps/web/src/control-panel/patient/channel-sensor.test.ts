import { describe, expect, it } from "vitest";

import { testSnapshot } from "../../session/fixtures.test-support.js";
import { CHANNEL_KEYS } from "./channel-model.js";
import {
  sensorAttached,
  sensorFollowedBy,
  sensorIsOff,
  sensorOfChannel,
} from "./channel-sensor.js";

describe("the sensor of a channel", () => {
  it("MX-61 gives HR the ECG leads, SpO2 its probe, NIBP the cuff, EtCO2 the line and the temperature its probe, RR none", () => {
    expect(CHANNEL_KEYS.map((key) => sensorOfChannel(key))).toEqual([
      "ecgLeads",
      "spo2Probe",
      "nibpCuff",
      "co2Line",
      undefined,
      "tempProbe",
    ]);
  });

  it("MX-62 makes RR follow the capnography line and every other channel its own sensor", () => {
    expect(CHANNEL_KEYS.map((key) => sensorFollowedBy(key))).toEqual([
      "ecgLeads",
      "spo2Probe",
      "nibpCuff",
      "co2Line",
      "co2Line",
      "tempProbe",
    ]);
  });

  it("MX-62 reads each sensor off the attachments, the ECG as attached with any cable", () => {
    const base = testSnapshot(1).attachments;
    expect(sensorAttached({ ...base, ecgLeads: { set: "none", off: [] } }, "ecgLeads")).toBe(false);
    expect(sensorAttached({ ...base, ecgLeads: { set: "limb3", off: ["LL"] } }, "ecgLeads")).toBe(
      true,
    );
    expect(sensorAttached({ ...base, spo2Probe: false }, "spo2Probe")).toBe(false);
    expect(sensorAttached({ ...base, nibpCuff: true }, "nibpCuff")).toBe(true);
    expect(sensorAttached({ ...base, co2Line: false }, "co2Line")).toBe(false);
    expect(sensorAttached({ ...base, tempProbe: true }, "tempProbe")).toBe(true);
  });

  it("MX-62 counts nothing as off while the attachments are not known", () => {
    for (const key of CHANNEL_KEYS) {
      expect(sensorIsOff(undefined, key)).toBe(false);
    }
  });
});
