import { describe, expect, it } from "vitest";

import { cabledPatient } from "../monitoring/patient.test-support.js";
import { ecgSettingsOf } from "./ecg-selectors.js";
import { manualRig, showPads, tapKey, therapyOf } from "./manual-rig.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

/** Switches sync on through the dialog. */
function syncOn(rig: MachineRig): void {
  rig.send({ type: "sync.enter" });
  rig.send({ type: "sync.confirm" });
}

/** The peaks of the R waves in the sync state. */
function peaksOf(rig: MachineRig): readonly number[] {
  return therapyOf(rig).manual?.sync.rwavePeaks ?? [];
}

/** A QRS of 90 ms at the time of the clock. */
function qrs(rig: MachineRig): number {
  const at = rig.clock.now();
  rig.send({ type: "patient.qrs", at, qrsMs: 90 });
  return at;
}

describe("MonitorD3 R-wave detection", () => {
  it("D3-SYN-008 D3-SYN-010 each QRS of the rhythm on the Pads source is an R wave while sync is on; its peak is the middle of the complex", () => {
    const rig = manualRig();
    syncOn(rig);
    const first = qrs(rig);
    rig.advance(1000);
    const second = qrs(rig);
    expect(peaksOf(rig)).toEqual([first + 45, second + 45]);
  });

  it("D3-SYN-008 no R wave is recorded while sync is off, and the markers go with Exit Sync", () => {
    const rig = manualRig();
    qrs(rig);
    expect(peaksOf(rig)).toEqual([]);
    syncOn(rig);
    qrs(rig);
    expect(peaksOf(rig)).toHaveLength(1);
    rig.send({ type: "sync.exit" });
    expect(peaksOf(rig)).toEqual([]);
  });

  it("D3-SYN-010 no R wave while the source is unavailable: Pads with the pads off, the pads cable unplugged", () => {
    const off = manualRig({ pads: false });
    syncOn(off);
    qrs(off);
    expect(peaksOf(off)).toEqual([]);
    const unplugged = manualRig({ simulation: { therapyCable: false } });
    syncOn(unplugged);
    qrs(unplugged);
    expect(peaksOf(unplugged)).toEqual([]);
  });

  it("D3-SYN-009 a Lead Select change switches the detection source at once: Pads (invalid) to a cable lead (valid), and back", () => {
    const rig = manualRig({ pads: false });
    syncOn(rig);
    expect(ecgSettingsOf(rig.snapshot()).ecg1).toBe("pads");
    qrs(rig);
    expect(peaksOf(rig)).toEqual([]);
    tapKey(rig, "lead");
    expect(ecgSettingsOf(rig.snapshot()).ecg1).not.toBe("pads");
    qrs(rig);
    expect(peaksOf(rig)).toHaveLength(1);
  });

  it("D3-SYN-010 a cable lead with its electrodes off is no source: no R wave", () => {
    const rig = manualRig({ pads: false });
    rig.send({
      type: "patient.updated",
      snapshot: cabledPatient({
        attachments: { pads: false, ecgLeads: { set: "limb3", off: ["LL", "RA", "LA"] } },
      }),
    });
    syncOn(rig);
    tapKey(rig, "lead");
    qrs(rig);
    expect(peaksOf(rig)).toEqual([]);
    showPads(rig, true);
  });

  it("D3-SYN-008 the peaks are kept for 30 s", () => {
    const rig = manualRig();
    syncOn(rig);
    qrs(rig);
    rig.advance(31_000);
    const late = qrs(rig);
    expect(peaksOf(rig)).toEqual([late + 45]);
  });

  it("D3-SYN-011 the 3 s without an R wave count from switch-on and from the last peak", () => {
    const rig = manualRig();
    syncOn(rig);
    const onAt = therapyOf(rig).manual?.sync.onAtMs ?? 0;
    rig.advance(2999);
    expect(rig.clock.now() - onAt).toBe(2999);
    qrs(rig);
    expect(therapyOf(rig).manual?.sync.lastRwaveAtMs).toBe(rig.clock.now() + 45);
  });
});
