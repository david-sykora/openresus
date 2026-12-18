import { describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3Mode } from "@openresus/protocol";

import { initialTraineeSettings } from "../machine/trainee-settings.js";
import { NO_THERAPY_FACTS } from "../therapy/therapy-facts.js";
import { BLANK_SOFT_KEY, DEVICE_SOFT_KEYS } from "./soft-keys.js";

import type { TargetView } from "./focus-target.js";

/** A view of the device for a mode. */
function view(mode: MonitorD3Mode): TargetView {
  return {
    mode,
    settings: initialTraineeSettings(monitorD3FactoryProfile),
    profile: monitorD3FactoryProfile,
    dialog: undefined,
    nibpMeasuring: false,
    alarmsRunning: true,
    alarmsOff: false,
    therapy: NO_THERAPY_FACTS,
    pacer: undefined,
  };
}

describe("MonitorD3 soft-key source of the device", () => {
  it("D3-SCR-057 D3-CTL-022 Monitor mode labels softLabel1 Freeze and softLabel2 Trends, both the Not Implemented notice, and leaves softLabel3 blank", () => {
    const [first, second, third] = DEVICE_SOFT_KEYS(view("monitor"));
    expect(first).toEqual({
      labelKey: "device.monitorD3.softkey.freeze",
      event: { type: "notice.show" },
    });
    expect(second).toEqual({
      labelKey: "device.monitorD3.softkey.trends",
      event: { type: "notice.show" },
    });
    expect(third).toBe(BLANK_SOFT_KEY);
  });

  it("D3-CTL-022 in Pacer mode every label of this source is blank without a pacer", () => {
    expect(DEVICE_SOFT_KEYS(view("pacer"))).toEqual([
      BLANK_SOFT_KEY,
      BLANK_SOFT_KEY,
      BLANK_SOFT_KEY,
    ]);
  });
});
