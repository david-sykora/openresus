import { describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { initialAlarmSettings } from "../alarm/alarm-settings.js";
import { QRS_TONE_ID, alarmSwitchesOf, qrsToneVolumeOf } from "./beat-tone.js";
import { initialEcgSettings } from "./ecg-settings.js";

import type { AlarmSwitches } from "./beat-tone.js";

const SETTINGS = initialEcgSettings(monitorD3FactoryProfile);

/** The profile with the HR and PR alarm switches. */
function profileWith(hr: boolean, pr: boolean): MonitorD3SetupProfile {
  return {
    ...monitorD3FactoryProfile,
    alarms: {
      ...monitorD3FactoryProfile.alarms,
      hr: { ...monitorD3FactoryProfile.alarms.hr, enabled: hr },
      pr: { ...monitorD3FactoryProfile.alarms.pr, enabled: pr },
    },
  };
}

describe("MonitorD3 QRS tone", () => {
  it("D3-ECG-071 OQ-2428 the alarm switches are those of the profile in force: the factory HR alarm is on and the PR alarm off", () => {
    expect(alarmSwitchesOf(initialAlarmSettings(monitorD3FactoryProfile.alarms))).toEqual({
      hr: true,
      pr: false,
    });
    expect(alarmSwitchesOf(initialAlarmSettings(profileWith(false, true).alarms))).toEqual({
      hr: false,
      pr: true,
    });
  });

  it.each([
    [true, false, 2],
    [true, true, 2],
    [false, false, 2],
    [false, true, undefined],
  ])(
    "D3-ECG-071 OQ-2428 with the HR alarm %s and the PR alarm %s tone-qrs plays at %s",
    (hr, pr, volume) => {
      const alarms: AlarmSwitches = { hr, pr };
      expect(qrsToneVolumeOf(true, "monitor", SETTINGS, alarms)).toBe(volume);
    },
  );

  it("D3-ECG-070 tone-qrs plays at QRS Volume 1 to 10 and not at 0", () => {
    const alarms: AlarmSwitches = { hr: true, pr: false };
    for (const volume of [1, 5, 10]) {
      expect(qrsToneVolumeOf(true, "monitor", { ...SETTINGS, qrsVolume: volume }, alarms)).toBe(
        volume,
      );
    }
    expect(qrsToneVolumeOf(true, "monitor", { ...SETTINGS, qrsVolume: 0 }, alarms)).toBeUndefined();
  });

  it("D3-ECG-071 no tone for a QRS that does not drive the HR (ECG1 not valid)", () => {
    expect(qrsToneVolumeOf(false, "monitor", SETTINGS, { hr: true, pr: false })).toBeUndefined();
  });

  it("D3-ECG-074 no QRS tone in AED mode; the volume is kept for the other modes", () => {
    const alarms: AlarmSwitches = { hr: true, pr: false };
    expect(qrsToneVolumeOf(true, "aed", SETTINGS, alarms)).toBeUndefined();
    for (const mode of ["monitor", "manual", "pacer"] as const) {
      expect(qrsToneVolumeOf(true, mode, SETTINGS, alarms), mode).toBe(2);
    }
  });

  it("D3-SND-014 the tone is tone-qrs", () => {
    expect(QRS_TONE_ID).toBe("tone-qrs");
  });
});
