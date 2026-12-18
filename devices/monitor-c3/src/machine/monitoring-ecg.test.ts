import { describe, expect, it } from "vitest";

import { click, dialPress, hold, rotate, sendPatient, snapshotOf } from "./harness.test-support.js";
import {
  monitoredPatient,
  monitoringOf,
  monitoringRig,
  patientWith,
  qrsEvery,
  qrsNow,
  technicalKeys,
  toneGains,
} from "./monitoring-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** The texts of the ECG cables on the status/alarm line. */
function ecgTexts(harness: Harness): readonly string[] {
  return technicalKeys(harness).filter((key) => key.startsWith("ecg"));
}

describe("the ECG channel after switch-on", () => {
  it("C3-ECG-003 starts with the label DEauto and no valid ECG, and keeps it without a patient", () => {
    const harness = monitoringRig();
    expect(monitoringOf(harness).ecg).toMatchObject({
      auto: "none",
      label: "de",
      upperValid: false,
    });
  });

  it("C3-ECG-003 EC02 shows lead II at switch-on when the 4-pole cable is on the patient", () => {
    const harness = monitoringRig({});
    expect(monitoringOf(harness).ecg).toMatchObject({ auto: "ii", label: "ii", upperValid: true });
  });

  it("C3-ECG-003 EC01 shows DE at switch-on when the pads are on the patient, also with the cable on", () => {
    const harness = monitoringRig({ attachments: { pads: true } });
    expect(monitoringOf(harness).ecg).toMatchObject({ auto: "de", label: "de" });
  });

  it("C3-ECG-003 takes the snapshot that arrived while the device was off", () => {
    const harness = monitoringRig();
    expect(snapshotOf(harness).context.patient).toBeUndefined();
    sendPatient(harness, monitoredPatient());
    expect(snapshotOf(harness).context.patient).toBeDefined();
    expect(monitoringOf(harness).ecg.auto).toBe("ii");
  });

  it("C3-ECG-003 EC03 EC04 follows the pads: DE when they are put on, II when they come off", () => {
    const harness = monitoringRig({});
    sendPatient(harness, monitoredPatient({ attachments: { pads: true } }));
    expect(monitoringOf(harness).ecg.auto).toBe("de");
    sendPatient(harness, monitoredPatient());
    expect(monitoringOf(harness).ecg).toMatchObject({ auto: "ii", label: "ii" });
  });

  it("C3-ECG-003 EC05 OQ-595 keeps the label of the last source when it is lost and nothing else is valid", () => {
    const harness = monitoringRig({
      attachments: { pads: true, ecgLeads: { set: "none", off: [] } },
    });
    sendPatient(harness, patientWith());
    expect(monitoringOf(harness).ecg).toMatchObject({
      auto: "lost",
      label: "de",
      upperValid: false,
    });
  });
});

describe("the no-signal line and the lead-off texts", () => {
  it("C3-ECG-013 shows the no-signal line from the start and the trace once a lead is valid", () => {
    const harness = monitoringRig();
    expect(monitoringOf(harness).ecg.signal.curve1.off).toBe(true);
    sendPatient(harness, monitoredPatient());
    expect(monitoringOf(harness).ecg.signal.curve1.off).toBe(false);
  });

  it("C3-ECG-019 OQ-587 shows `ECG electrode R loose` 1 s after an electrode comes off and removes it in the frame the electrode is back", () => {
    const harness = monitoringRig({});
    harness.clock.advanceBy(5000);
    sendPatient(
      harness,
      monitoredPatient({ attachments: { ecgLeads: { set: "limb5", off: ["RA"] } } }),
    );
    expect(ecgTexts(harness)).toEqual([]);
    harness.clock.advanceBy(999);
    expect(ecgTexts(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(ecgTexts(harness)).toEqual(["ecgElectrodeLoose"]);
    expect(
      snapshotOf(harness).context.messages.technical.find(
        (entry) => entry.key === "ecgElectrodeLoose",
      )?.params,
    ).toEqual({ x: "R" });
    sendPatient(harness, monitoredPatient());
    expect(ecgTexts(harness)).toEqual([]);
  });

  it("C3-ECG-019 shows `ECG cable (4-pole) loose` after the lead set became none, and none before the cable delivered a valid ECG (OQ-596)", () => {
    const never = monitoringRig();
    sendPatient(never, patientWith());
    never.clock.advanceBy(5000);
    expect(ecgTexts(never)).toEqual([]);
    const harness = monitoringRig({});
    sendPatient(harness, patientWith());
    harness.clock.advanceBy(1000);
    expect(ecgTexts(harness)).toEqual(["ecgCable4Loose"]);
  });

  it("C3-ECG-019 removes the texts at switch-off", () => {
    const harness = monitoringRig({ attachments: { ecgLeads: { set: "limb5", off: ["RA"] } } });
    harness.clock.advanceBy(1000);
    expect(ecgTexts(harness)).toEqual(["ecgElectrodeLoose"]);
    hold(harness, "on", 8000);
    expect(snapshotOf(harness).context.messages.technical).toEqual([]);
    expect(snapshotOf(harness).matches("off")).toBe(true);
  });

  it("C3-ECG-013 shows the no-signal line of the curve 1 s after its lead is lost and not for a lead that stays valid", () => {
    const harness = monitoringRig({});
    harness.clock.advanceBy(3000);
    sendPatient(
      harness,
      monitoredPatient({ attachments: { ecgLeads: { set: "limb5", off: ["LA"] } } }),
    );
    harness.clock.advanceBy(999);
    expect(monitoringOf(harness).ecg.signal.curve2.off).toBe(false);
    harness.clock.advanceBy(1);
    expect(monitoringOf(harness).ecg.signal.curve2.off).toBe(true);
    expect(monitoringOf(harness).ecg.signal.curve1.off).toBe(false);
  });
});

describe("the heart rate and the beats", () => {
  it("C3-ECG-018 shows the first HR value 5 s after the upper lead became valid", () => {
    const harness = monitoringRig({});
    qrsEvery(harness, 1000, 4);
    expect(monitoringOf(harness).ecg).toMatchObject({ hrState: "pending", hr: undefined });
    harness.clock.advanceBy(1000);
    qrsNow(harness);
    expect(monitoringOf(harness).ecg).toMatchObject({ hrState: "value", hr: 60 });
  });

  it("C3-ECG-017 EC18 shows the bars after 3.3 s without a QRS", () => {
    const harness = monitoringRig({});
    qrsEvery(harness, 1000, 6);
    expect(monitoringOf(harness).ecg.hr).toBe(60);
    harness.clock.advanceBy(3299);
    expect(monitoringOf(harness).ecg.hr).toBe(60);
    harness.clock.advanceBy(1);
    expect(monitoringOf(harness).ecg).toMatchObject({ hrState: "none", hr: undefined, beats: [] });
  });

  it("C3-ECG-017 shows the bars when the upper lead is lost and starts the wait again when it is back", () => {
    const harness = monitoringRig({});
    qrsEvery(harness, 1000, 6);
    sendPatient(harness, patientWith());
    expect(monitoringOf(harness).ecg).toMatchObject({ hr: undefined, hrState: "none" });
    sendPatient(harness, monitoredPatient());
    expect(monitoringOf(harness).ecg.hrState).toBe("pending");
  });

  it("C3-ECG-007 EC15 draws the heart symbol for 200 ms at each QRS", () => {
    const harness = monitoringRig({});
    qrsNow(harness);
    expect(monitoringOf(harness).ecg.heart).toBe("ecg");
    harness.clock.advanceBy(199);
    expect(monitoringOf(harness).ecg.heart).toBe("ecg");
    harness.clock.advanceBy(1);
    expect(monitoringOf(harness).ecg.heart).toBe("off");
  });

  it("C3-ECG-008 EC15 marks each QRS while ecg.qrsMarker is on and does not take a QRS without a valid lead", () => {
    const harness = monitoringRig({});
    qrsNow(harness);
    expect(monitoringOf(harness).ecg.marks).toEqual([harness.clock.now()]);
    const bare = monitoringRig();
    qrsNow(bare);
    expect(monitoringOf(bare).ecg.marks).toEqual([]);
    expect(monitoringOf(bare).ecg.heart).toBe("off");
  });

  it("C3-ECG-035 starts every mission without beats, values or markers", () => {
    const harness = monitoringRig({});
    qrsEvery(harness, 1000, 6);
    expect(monitoringOf(harness).ecg.marks.length).toBeGreaterThan(0);
    hold(harness, "on", 8000);
    expect(monitoringOf(harness).ecg).toMatchObject({
      beats: [],
      hr: undefined,
      marks: [],
      heart: "off",
    });
  });
});

describe("the QRS/pulse tone", () => {
  it("C3-ECG-025 C3-SND-006 is Off at every switch-on and sounds nothing", () => {
    const harness = monitoringRig({});
    expect(snapshotOf(harness).context.sound.volumes.qrs).toBe("off");
    qrsNow(harness);
    expect(toneGains(harness).filter((gain) => gain < 1)).toEqual([]);
  });

  it("C3-ECG-022 C3-SND-007 sounds one tone-qrs per QRS at the volume applied by softkey 1", () => {
    const harness = monitoringRig({});
    click(harness, "soft1");
    click(harness, "soft1");
    expect(snapshotOf(harness).context.sound.volumes.qrs).toBe(4);
    qrsNow(harness);
    expect(toneGains(harness).at(-1)).toBe(0.4);
    click(harness, "soft1");
    click(harness, "soft1");
    expect(snapshotOf(harness).context.sound.volumes.qrs).toBe(8);
    qrsNow(harness);
    expect(toneGains(harness).at(-1)).toBe(0.8);
  });

  it("C3-ECG-022 sounds the tone with the QRS menu still open", () => {
    const harness = monitoringRig({});
    click(harness, "soft1");
    click(harness, "soft1");
    qrsNow(harness);
    expect(snapshotOf(harness).context.ui.softkeyMenu).toBeDefined();
    expect(toneGains(harness).at(-1)).toBe(0.4);
  });

  it("C3-ECG-022 sounds no tone for a QRS without a valid lead", () => {
    const harness = monitoringRig();
    click(harness, "soft1");
    click(harness, "soft1");
    qrsNow(harness);
    expect(toneGains(harness)).toEqual([]);
  });
});

describe("the context menu of the ECG curves", () => {
  function openCurveMenu(curve: 1 | 2): ReturnType<typeof monitoringRig> {
    const harness = monitoringRig({});
    rotate(harness, 1, curve);
    dialPress(harness);
    return harness;
  }

  it("C3-ECG-027 MO10 MO12 confirms a lead in the lead row: the lead applies at once, the menu closes and the field stays highlighted", () => {
    const harness = openCurveMenu(2);
    rotate(harness, 1, 1);
    dialPress(harness);
    rotate(harness, -1, 1);
    dialPress(harness);
    expect(monitoringOf(harness).ecg.leads.curve2).toBe("II");
    expect(snapshotOf(harness).context.ui.menu).toBeUndefined();
    expect(snapshotOf(harness).context.ui.highlight).toBe("curve2");
    expect(monitoringOf(harness).ecg.traceFrom.curve2).toBe(harness.clock.now() + 1000);
  });

  it("C3-ECG-027 MO14 leaves the edit with the old value on Back", () => {
    const harness = openCurveMenu(2);
    rotate(harness, 1, 1);
    dialPress(harness);
    rotate(harness, 1, 2);
    click(harness, "back");
    expect(monitoringOf(harness).ecg.leads.curve2).toBe("III");
    expect(snapshotOf(harness).context.ui.menu).toBeDefined();
  });

  it("C3-ECG-027 stops the value at the ends of its list", () => {
    const harness = openCurveMenu(1);
    rotate(harness, 1, 2);
    dialPress(harness);
    rotate(harness, 1, 20);
    dialPress(harness);
    expect(monitoringOf(harness).display.ecgSpeed).toBe(50);
    dialPress(harness);
    rotate(harness, 1, 2);
    dialPress(harness);
    rotate(harness, -1, 20);
    dialPress(harness);
    expect(monitoringOf(harness).display.ecgSpeed).toBe(12.5);
  });

  it("C3-ECG-010 C3-ECG-027 confirms a gain for all ECG curves", () => {
    const harness = openCurveMenu(1);
    rotate(harness, 1, 3);
    dialPress(harness);
    rotate(harness, -1, 1);
    dialPress(harness);
    expect(monitoringOf(harness).display.ecgGain).toBe(0.5);
  });

  it("C3-ECG-016 C3-ECG-026 EC21 EC22 toggles the 20 Hz filter with the filter row, closes the menu and keeps the field highlighted", () => {
    const harness = openCurveMenu(1);
    rotate(harness, 1, 4);
    dialPress(harness);
    expect(monitoringOf(harness).display.filter20Hz).toBe(true);
    expect(snapshotOf(harness).context.ui.menu).toBeUndefined();
    expect(snapshotOf(harness).context.ui.highlight).toBe("curve1");
    dialPress(harness);
    rotate(harness, 1, 4);
    dialPress(harness);
    expect(monitoringOf(harness).display.filter20Hz).toBe(false);
  });

  it("C3-ECG-033 MO08 shows the Not Implemented notice on the first row and the menu stays open", () => {
    const harness = openCurveMenu(1);
    dialPress(harness);
    expect(harness.events).toContain("notice.show");
    expect(snapshotOf(harness).context.ui.menu).toBeDefined();
  });

  it("C3-ECG-004 MO09 has no effect on a greyed row of curve field 1 in AED mode", () => {
    const harness = monitoringRig({});
    click(harness, "aed");
    harness.clock.advanceBy(100);
    rotate(harness, 1);
    dialPress(harness);
    rotate(harness, 1, 1);
    const before = harness.events.length;
    dialPress(harness);
    expect(monitoringOf(harness).ecg.leads.curve1).toBe("auto");
    expect(harness.events.slice(before)).not.toContain("menu.select");
  });

  it("C3-ECG-035 returns every menu change to the setup profile at the next switch-on", () => {
    const harness = openCurveMenu(1);
    rotate(harness, 1, 4);
    dialPress(harness);
    expect(monitoringOf(harness).display.filter20Hz).toBe(true);
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(20_000);
    expect(monitoringOf(harness).display.filter20Hz).toBe(false);
  });
});
