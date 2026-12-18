import { afterEach, describe, expect, it } from "vitest";

import { topRowFor } from "../screen/main-screen-model.js";
import { translator } from "../screen/screen.test-support.js";
import { alarmDriveOf } from "./alarm-drive.js";
import { indicatorsOf } from "./indicators.js";
import { chargeFully, hold, manualRig, therapyOf } from "./manual-rig.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

function manual(): MachineRig {
  const rig = manualRig();
  rigs.push(rig);
  return rig;
}

/** The signals of 05 the top row, the symbol and the key backlight show now. */
function signalsOf(rig: MachineRig): string {
  const top = topRowFor(rig.snapshot(), rig.clock.now(), translator("en"));
  const key = indicatorsOf(rig.snapshot(), rig.clock.now()).alarmPauseLit;
  return `${top.phys?.text ?? "-"} | ${top.alarmSymbol ?? "-"} | ${key ? "key lit" : "key unlit"}`;
}

const OFF = "Alarm Off | alarmOff | key lit";
const NORMAL = "- | - | key unlit";

function syncOn(rig: MachineRig): void {
  rig.send({ type: "sync.enter" });
  rig.send({ type: "sync.confirm" });
}

describe("MonitorD3 alarm signals in Manual Defib mode and sync", () => {
  it("D3-MAN-005 D3-ALM-098 D3-ALM-101 D3-ALM-113 Manual Defib mode starts with alarms off: the text Alarm Off, the alarm off symbol and the red Alarm Pause key", () => {
    expect(signalsOf(manual())).toBe(OFF);
  });

  it("D3-SYN-006 AP07 sync switched on gives the signals of the state normal: no text, no symbol, the key unlit", () => {
    const rig = manual();
    syncOn(rig);
    expect(therapyOf(rig).manual?.sync.on).toBe(true);
    expect(signalsOf(rig)).toBe(NORMAL);
    expect(alarmDriveOf(rig.snapshot(), rig.clock.now()).pauseBacklight).toBe(false);
  });

  it("D3-SYN-007 D3-MAN-006 AP08 Exit Sync gives the Alarm Off signals again", () => {
    const rig = manual();
    syncOn(rig);
    rig.send({ type: "sync.exit" });
    expect(signalsOf(rig)).toBe(OFF);
  });

  it("D3-MAN-006 D3-SYN-017 AP08 the automatic end of sync after a shock gives the Alarm Off signals again", () => {
    const rig = manual();
    syncOn(rig);
    chargeFully(rig);
    hold(rig, "shock");
    rig.send({ type: "patient.qrs", at: rig.clock.now() + 100, qrsMs: 90 });
    rig.advance(400);
    expect(therapyOf(rig).manual?.sync.on).toBe(false);
    expect(signalsOf(rig)).toBe(OFF);
  });
});
