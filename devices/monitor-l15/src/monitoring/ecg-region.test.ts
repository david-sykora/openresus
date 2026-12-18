import { describe, expect, it } from "vitest";

import {
  BOOT_MS,
  powerOn,
  send,
  snapshotOf,
  startMachine,
} from "../machine/harness.test-support.js";
import { selectMonitoring } from "../machine/index.js";
import { monitorL15Machine } from "../machine/monitor-l15-machine.js";
import { factoryProfile } from "../setup-profile.js";
import { monitoredMachine, monitoringOf, shownMessages, showPatient } from "./rig.test-support.js";

import type { Harness } from "../machine/harness.test-support.js";

function menuOf(harness: Harness): string | undefined {
  return snapshotOf(harness).context.menu?.id;
}

function highlightedOf(harness: Harness): number | undefined {
  const { menu } = snapshotOf(harness).context;
  return menu?.kind === "list" ? menu.highlighted : undefined;
}

function channel1Of(harness: Harness): string {
  return snapshotOf(harness).context.settings.channel1;
}

const ACTIVE_ON_PACER = monitorL15Machine.provide({ guards: { pacerOn: () => true } });

describe("ecg region: LEAD and SIZE", () => {
  it("L15-ECG-002 switches channel 1 from a lead to Paddles at once and opens the Lead menu 0.1 s later", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.lead" });
    expect(channel1Of(harness)).toBe("paddles");
    expect(menuOf(harness)).toBeUndefined();
    harness.clock.advanceBy(99);
    expect(menuOf(harness)).toBeUndefined();
    harness.clock.advanceBy(1);
    expect(menuOf(harness)).toBe("lead");
    expect(highlightedOf(harness)).toBe(0);
  });

  it("L15-ECG-002 switches channel 1 from Paddles to II and highlights II in the opened menu", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.lead" });
    harness.clock.advanceBy(100);
    send(harness, { type: "press.home" });
    send(harness, { type: "press.lead" });
    expect(channel1Of(harness)).toBe("II");
    harness.clock.advanceBy(100);
    expect(highlightedOf(harness)).toBe(2);
  });

  it("L15-ECG-002 starts the trace of the new lead 0.4 s after the press", () => {
    const harness = monitoredMachine();
    harness.clock.advanceBy(1000);
    send(harness, { type: "press.lead" });
    const { timeline } = monitoringOf(harness).ecg;
    expect(timeline.at(-1)).toEqual({
      fromMs: BOOT_MS + 1000 + 400,
      source: "paddles",
      sizeIndex: 2,
    });
    expect(timeline.at(-2)?.source).toBe("II");
  });

  it("L15-ECG-002 selects the next lead with each further press while the menu is open", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.lead" });
    harness.clock.advanceBy(100);
    send(harness, { type: "press.lead" });
    expect(channel1Of(harness)).toBe("I");
    expect(highlightedOf(harness)).toBe(1);
    send(harness, { type: "press.lead" });
    expect(channel1Of(harness)).toBe("II");
  });

  it("L15-ECG-002 moves the highlight and the selection with the speed dial in either direction and stops at the ends", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.lead" });
    harness.clock.advanceBy(100);
    send(harness, { type: "dial.rotate", delta: -1 });
    expect(channel1Of(harness)).toBe("paddles");
    send(harness, { type: "dial.rotate", delta: 1 });
    send(harness, { type: "dial.rotate", delta: 1 });
    expect(channel1Of(harness)).toBe("II");
    for (let turn = 0; turn < 12; turn += 1) {
      send(harness, { type: "dial.rotate", delta: 1 });
    }
    expect(highlightedOf(harness)).toBe(8);
  });

  it("L15-ECG-002 closes the Lead menu on a speed dial press and keeps the lead", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.lead" });
    harness.clock.advanceBy(100);
    send(harness, { type: "dial.rotate", delta: 1 });
    send(harness, { type: "dial.press" });
    expect(menuOf(harness)).toBeUndefined();
    expect(channel1Of(harness)).toBe("I");
  });

  it("L15-ECG-002 closes the Lead menu after the menu timeout and restarts the timeout with each press", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.lead" });
    harness.clock.advanceBy(100);
    harness.clock.advanceBy(20_000);
    send(harness, { type: "press.lead" });
    harness.clock.advanceBy(20_000);
    expect(menuOf(harness)).toBe("lead");
    harness.clock.advanceBy(10_000);
    expect(menuOf(harness)).toBeUndefined();
  });

  it("L15-ECG-002 OQ-161 only opens the menu while pacing", () => {
    const harness = monitoredMachine({}, { machine: ACTIVE_ON_PACER });
    send(harness, { type: "press.lead" });
    expect(channel1Of(harness)).toBe("II");
    expect(menuOf(harness)).toBe("lead");
  });

  it("L15-ECG-002 L15-ECG-012 reaches V1 to V6 with each further press of LEAD and the speed dial on the 12-lead cable", () => {
    const harness = monitoredMachine({ attachments: { ecgLeads: { set: "twelveLead", off: [] } } });
    send(harness, { type: "press.lead" });
    harness.clock.advanceBy(100);
    for (let press = 0; press < 6; press += 1) {
      send(harness, { type: "press.lead" });
    }
    expect(channel1Of(harness)).toBe("aVF");
    const reached: string[] = [];
    for (let press = 0; press < 6; press += 1) {
      send(harness, { type: "press.lead" });
      reached.push(channel1Of(harness));
    }
    expect(reached).toEqual(["V1", "V2", "V3", "V4", "V5", "V6"]);
    send(harness, { type: "press.lead" });
    expect(channel1Of(harness)).toBe("II");
    expect(snapshotOf(harness).context.settings).toMatchObject({ channel3: "co2" });
    send(harness, { type: "dial.rotate", delta: -1 });
    expect(channel1Of(harness)).toBe("V6");
    for (let turn = 0; turn < 3; turn += 1) {
      send(harness, { type: "dial.rotate", delta: -1 });
    }
    expect(channel1Of(harness)).toBe("V3");
  });

  it("L15-ECG-002 L15-ECG-012 reaches V1 and stops there with the speed dial on the 5-wire cable", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.lead" });
    harness.clock.advanceBy(100);
    for (let turn = 0; turn < 7; turn += 1) {
      send(harness, { type: "dial.rotate", delta: 1 });
    }
    expect(channel1Of(harness)).toBe("V1");
    expect(highlightedOf(harness)).toBe(7);
  });

  it("L15-ECG-012 lists the leads by the connected cable", () => {
    const harness = monitoredMachine({ attachments: { ecgLeads: { set: "limb3", off: [] } } });
    send(harness, { type: "press.lead" });
    harness.clock.advanceBy(100);
    const { menu } = snapshotOf(harness).context;
    expect(menu?.kind === "list" ? menu.items.length : 0).toBe(5);
  });

  it("L15-ECG-012 sets channel 1 only for an ordinary lead and II, none, CO2 for the last entry", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.lead" });
    harness.clock.advanceBy(100);
    send(harness, { type: "dial.rotate", delta: 1 });
    expect(snapshotOf(harness).context.settings).toMatchObject({
      channel1: "I",
      channel2: "none",
      channel3: "none",
    });
    for (let turn = 0; turn < 8; turn += 1) {
      send(harness, { type: "dial.rotate", delta: 1 });
    }
    expect(snapshotOf(harness).context.settings).toEqual(
      expect.objectContaining({ channel1: "II", channel2: "none", channel3: "co2" }),
    );
    expect(menuOf(harness)).toBe("lead");
  });

  it("L15-ECG-003 opens the Size menu with the current size highlighted and does not change the size", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.size" });
    expect(menuOf(harness)).toBe("size");
    expect(highlightedOf(harness)).toBe(2);
    expect(monitoringOf(harness).ecg.sizeIndex).toBe(2);
  });

  it("L15-ECG-003 selects the next size with each press of SIZE while the menu is open, from now on", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.size" });
    harness.clock.advanceBy(500);
    send(harness, { type: "press.size" });
    const { ecg } = monitoringOf(harness);
    expect(ecg.sizeIndex).toBe(3);
    expect(ecg.timeline.at(-1)).toEqual({ fromMs: BOOT_MS + 500, source: "II", sizeIndex: 3 });
  });

  it("L15-ECG-003 changes the size with the speed dial and stops at the largest size", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.size" });
    for (let turn = 0; turn < 10; turn += 1) {
      send(harness, { type: "dial.rotate", delta: 1 });
    }
    expect(monitoringOf(harness).ecg.sizeIndex).toBe(7);
    send(harness, { type: "dial.rotate", delta: -1 });
    expect(monitoringOf(harness).ecg.sizeIndex).toBe(6);
  });

  it("L15-ECG-003 OQ-260 sets the size back to x1.0 at power on", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.size" });
    send(harness, { type: "press.size" });
    send(harness, { type: "press.home" });
    send(harness, { type: "press.on" });
    harness.clock.advanceBy(2000);
    send(harness, { type: "release.on" });
    send(harness, { type: "press.on" });
    send(harness, { type: "release.on" });
    harness.clock.advanceBy(BOOT_MS);
    expect(monitoringOf(harness).ecg.sizeIndex).toBe(2);
  });

  it("L15-ECG-014 changes the lead and the size of the label in the same step as the selection", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.size" });
    send(harness, { type: "press.size" });
    expect(snapshotOf(harness).context.monitoring.ecg.sizeIndex).toBe(3);
    send(harness, { type: "press.lead" });
    expect(channel1Of(harness)).toBe("paddles");
  });
});

describe("ecg region: signal", () => {
  it("L15-ECG-004 shows Paddles Leads Off for Paddles without the therapy electrodes and removes it when they are on", () => {
    const harness = monitoredMachine({ attachments: { pads: false } });
    send(harness, { type: "press.lead" });
    expect(shownMessages(harness)).toContain("paddlesLeadsOff");
    showPatient(harness, { attachments: { pads: true } });
    expect(shownMessages(harness)).not.toContain("paddlesLeadsOff");
  });

  it("L15-ECG-005 names a single electrode that is off after 0.6 s", () => {
    const harness = monitoredMachine();
    showPatient(harness, { attachments: { ecgLeads: { set: "limb5", off: ["LL"] } } });
    harness.clock.advanceBy(599);
    expect(shownMessages(harness)).not.toContain("leadOff");
    harness.clock.advanceBy(1);
    const message = snapshotOf(harness).context.messages.active.find(
      (entry) => entry.key === "leadOff",
    );
    expect(message?.params).toEqual({ label: "LL" });
  });

  it("L15-ECG-005 shows ECG Leads Off when several electrodes are off and removes it when they are on", () => {
    const harness = monitoredMachine();
    showPatient(harness, { attachments: { ecgLeads: { set: "limb5", off: ["RA", "LL"] } } });
    harness.clock.advanceBy(600);
    expect(shownMessages(harness)).toContain("ecgLeadsOff");
    showPatient(harness, { attachments: { ecgLeads: { set: "limb5", off: [] } } });
    expect(shownMessages(harness)).not.toContain("ecgLeadsOff");
  });

  it("L15-ECG-005 shows nothing when an electrode comes back within 0.6 s", () => {
    const harness = monitoredMachine();
    showPatient(harness, { attachments: { ecgLeads: { set: "limb5", off: ["LL"] } } });
    harness.clock.advanceBy(300);
    showPatient(harness, { attachments: { ecgLeads: { set: "limb5", off: [] } } });
    harness.clock.advanceBy(1000);
    expect(shownMessages(harness)).toEqual([]);
  });

  it("L15-ECG-005 renews the message when another electrode comes off", () => {
    const harness = monitoredMachine();
    showPatient(harness, { attachments: { ecgLeads: { set: "limb5", off: ["LL"] } } });
    harness.clock.advanceBy(600);
    showPatient(harness, { attachments: { ecgLeads: { set: "limb5", off: ["RA", "LL"] } } });
    expect(shownMessages(harness)).toEqual(["ecgLeadsOff"]);
  });

  it("L15-ECG-006 shows Connect ECG Leads for a limb lead with no cable and no electrodes", () => {
    const harness = monitoredMachine({
      attachments: { pads: false, ecgLeads: { set: "none", off: [] } },
    });
    expect(shownMessages(harness)).toContain("connectEcgLeads");
    showPatient(harness, { attachments: { pads: false, ecgLeads: { set: "limb3", off: [] } } });
    expect(shownMessages(harness)).not.toContain("connectEcgLeads");
  });

  it("L15-ECG-004 OQ-256 counts a limb lead with the therapy electrodes alone as sensed", () => {
    const harness = monitoredMachine({
      attachments: { pads: true, ecgLeads: { set: "none", off: [] } },
    });
    expect(shownMessages(harness)).toEqual([]);
    expect(monitoringOf(harness).ecg.sourceLost).toBe(false);
  });

  it("L15-ECG-001 marks channel 1 as lost while the signal is lost", () => {
    const harness = monitoredMachine({ attachments: { pads: false } });
    send(harness, { type: "press.lead" });
    expect(monitoringOf(harness).ecg.sourceLost).toBe(true);
    expect(snapshotOf(harness).matches({ on: { ecg: { signal: "paddlesOff" } } })).toBe(true);
  });
});

describe("ecg region: chest leads", () => {
  function onChestLead(
    lead: "V1" | "V3" | "V6",
    attachments: Parameters<typeof monitoredMachine>[0] = {},
  ): Harness {
    const harness = monitoredMachine(attachments);
    send(harness, { type: "lead.select", entry: { kind: "source", source: lead } });
    return harness;
  }

  it("L15-ECG-005 L15-ECG-004 shows V3 Leads Off 0.6 s after the electrode V3 comes off and removes it when it is on", () => {
    const harness = onChestLead("V3", {
      attachments: { ecgLeads: { set: "twelveLead", off: [] } },
    });
    showPatient(harness, { attachments: { ecgLeads: { set: "twelveLead", off: ["V3"] } } });
    harness.clock.advanceBy(599);
    expect(shownMessages(harness)).toEqual([]);
    expect(selectMonitoring(snapshotOf(harness)).ecgDisconnected).toBe(false);
    harness.clock.advanceBy(1);
    expect(selectMonitoring(snapshotOf(harness)).ecgDisconnected).toBe(true);
    const message = snapshotOf(harness).context.messages.active.find(
      (entry) => entry.key === "leadOff",
    );
    expect(message?.params).toEqual({ label: "V3" });
    expect(snapshotOf(harness).matches({ on: { ecg: { signal: "lost" } } })).toBe(true);
    expect(monitoringOf(harness).ecg.sourceLost).toBe(true);
    showPatient(harness, { attachments: { ecgLeads: { set: "twelveLead", off: [] } } });
    expect(shownMessages(harness)).toEqual([]);
    expect(monitoringOf(harness).ecg.sourceLost).toBe(false);
  });

  it("L15-ECG-005 names the chest electrode V1 of the 5-wire cable V1", () => {
    const harness = onChestLead("V1", { attachments: { ecgLeads: { set: "limb5", off: ["V"] } } });
    harness.clock.advanceBy(600);
    const message = snapshotOf(harness).context.messages.active.find(
      (entry) => entry.key === "leadOff",
    );
    expect(message?.params).toEqual({ label: "V1" });
  });

  it("L15-ECG-005 shows ECG Leads Off when a limb electrode is off as well as the chest electrode", () => {
    const harness = onChestLead("V3", {
      attachments: { ecgLeads: { set: "twelveLead", off: ["V3", "RA"] } },
    });
    harness.clock.advanceBy(600);
    expect(shownMessages(harness)).toEqual(["ecgLeadsOff"]);
  });

  it("L15-ECG-013 takes the rate from the SpO2 pulse while a chest lead has no signal", () => {
    const harness = onChestLead("V3", {
      attachments: { ecgLeads: { set: "twelveLead", off: ["V3"] } },
    });
    harness.clock.advanceBy(600);
    expect(snapshotOf(harness).matches({ on: { ecg: { hr: "prSpo2" } } })).toBe(true);
  });

  it("L15-ECG-013 has no HR source while a chest lead has no signal and there is no pulse", () => {
    const harness = onChestLead("V3", {
      attachments: { spo2Probe: false, ecgLeads: { set: "twelveLead", off: ["V3"] } },
    });
    harness.clock.advanceBy(600);
    expect(snapshotOf(harness).matches({ on: { ecg: { hr: "none" } } })).toBe(true);
  });

  it("OQ-367 counts a chest lead the cable does not have as off and keeps the source of channel 1", () => {
    const harness = onChestLead("V3", {
      attachments: { ecgLeads: { set: "twelveLead", off: [] } },
    });
    harness.clock.advanceBy(600);
    expect(shownMessages(harness)).toEqual([]);
    showPatient(harness, { attachments: { ecgLeads: { set: "limb5", off: [] } } });
    harness.clock.advanceBy(599);
    expect(shownMessages(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    const message = snapshotOf(harness).context.messages.active.find(
      (entry) => entry.key === "leadOff",
    );
    expect(message?.params).toEqual({ label: "V3" });
    expect(channel1Of(harness)).toBe("V3");
    expect(monitoringOf(harness).ecg.sourceLost).toBe(true);
    expect(snapshotOf(harness).matches({ on: { ecg: { hr: "prSpo2" } } })).toBe(true);
  });

  it("OQ-367 brings the signal back when the 12-lead cable is connected again", () => {
    const harness = onChestLead("V6", {
      attachments: { ecgLeads: { set: "limb5", off: [] } },
    });
    harness.clock.advanceBy(600);
    expect(shownMessages(harness)).toEqual(["leadOff"]);
    showPatient(harness, { attachments: { ecgLeads: { set: "twelveLead", off: [] } } });
    expect(shownMessages(harness)).toEqual([]);
    expect(channel1Of(harness)).toBe("V6");
  });
});

describe("ecg region: heart rate", () => {
  function beatsEvery(harness: Harness, intervalMs: number, count: number): void {
    for (let beat = 0; beat < count; beat += 1) {
      harness.clock.advanceBy(intervalMs);
      send(harness, { type: "qrs.detected", at: harness.clock.now(), qrsMs: 90 });
    }
  }

  it("L15-ECG-007 records the time of each QRS complex for the heart symbol", () => {
    const harness = monitoredMachine();
    harness.clock.advanceBy(700);
    send(harness, { type: "qrs.detected", at: harness.clock.now(), qrsMs: 90 });
    expect(monitoringOf(harness).ecg.lastQrsAtMs).toBe(BOOT_MS + 700);
  });

  it("L15-ECG-008 plays tone-qrs on each QRS complex only when the QRS volume is above 0", () => {
    const harness = monitoredMachine();
    send(harness, { type: "qrs.detected", at: harness.clock.now(), qrsMs: 90 });
    expect(harness.tones).not.toContain("tone-qrs");
    send(harness, { type: "ui.qrsVolume", volume: 4 });
    send(harness, { type: "qrs.detected", at: harness.clock.now(), qrsMs: 90 });
    expect(harness.tones.filter((id) => id === "tone-qrs")).toHaveLength(1);
  });

  it("L15-SET-212 starts with the QRS volume of the setup profile and plays tone-qrs from the first QRS complex", () => {
    const setup = {
      ...factoryProfile,
      simulation: { ...factoryProfile.simulation, qrsVolumeAtPowerOn: 5 },
    };
    const harness = monitoredMachine({}, { setup });
    expect(monitoringOf(harness).ecg.qrsVolume).toBe(5);
    send(harness, { type: "qrs.detected", at: harness.clock.now(), qrsMs: 90 });
    expect(harness.tones.filter((id) => id === "tone-qrs")).toHaveLength(1);
    send(harness, { type: "ui.qrsVolume", volume: 0 });
    send(harness, { type: "press.on" });
    harness.clock.advanceBy(2000);
    send(harness, { type: "release.on" });
    send(harness, { type: "press.on" });
    send(harness, { type: "release.on" });
    expect(monitoringOf(harness).ecg.qrsVolume).toBe(5);
  });

  it("L15-ECG-008 sets the QRS volume back to 0 at power on", () => {
    const harness = monitoredMachine();
    send(harness, { type: "ui.qrsVolume", volume: 6 });
    expect(monitoringOf(harness).ecg.qrsVolume).toBe(6);
    send(harness, { type: "press.on" });
    harness.clock.advanceBy(2000);
    send(harness, { type: "release.on" });
    send(harness, { type: "press.on" });
    send(harness, { type: "release.on" });
    expect(monitoringOf(harness).ecg.qrsVolume).toBe(0);
  });

  it("L15-ECG-013 L15-SCR-039 OQ-177 shows no HR until 3 s after the first QRS and then the averaged rate", () => {
    const harness = monitoredMachine();
    beatsEvery(harness, 750, 4);
    expect(monitoringOf(harness).ecg.hrReady).toBe(false);
    beatsEvery(harness, 750, 1);
    expect(monitoringOf(harness).ecg.hrReady).toBe(true);
    expect(monitoringOf(harness).ecg.hrBpm).toBeCloseTo(80, 0);
  });

  it("L15-SCR-039 recomputes the HR every 2 s from the last 8 s", () => {
    const harness = monitoredMachine();
    beatsEvery(harness, 750, 8);
    const before = monitoringOf(harness).ecg.hrBpm;
    expect(before).toBeCloseTo(80, 0);
    harness.clock.advanceBy(9000);
    expect(monitoringOf(harness).ecg.hrBpm).toBeUndefined();
  });

  it("L15-ECG-013 takes the rate from the SpO2 pulse while the ECG is lost and the probe gives a pulse", () => {
    const harness = monitoredMachine();
    showPatient(harness, { attachments: { ecgLeads: { set: "limb5", off: ["LL"] } } });
    harness.clock.advanceBy(600);
    expect(snapshotOf(harness).matches({ on: { ecg: { hr: "prSpo2" } } })).toBe(true);
  });

  it("L15-ECG-013 has no HR source while the ECG is lost and there is no pulse", () => {
    const harness = monitoredMachine({ attachments: { spo2Probe: false } });
    showPatient(harness, {
      attachments: { spo2Probe: false, ecgLeads: { set: "limb5", off: ["LL"] } },
    });
    harness.clock.advanceBy(600);
    expect(snapshotOf(harness).matches({ on: { ecg: { hr: "none" } } })).toBe(true);
  });

  it("L15-ECG-013 returns to the ECG and starts the average again when the ECG comes back", () => {
    const harness = monitoredMachine();
    beatsEvery(harness, 750, 6);
    showPatient(harness, { attachments: { ecgLeads: { set: "limb5", off: ["LL"] } } });
    harness.clock.advanceBy(600);
    showPatient(harness, { attachments: { ecgLeads: { set: "limb5", off: [] } } });
    expect(snapshotOf(harness).matches({ on: { ecg: { hr: "ecg" } } })).toBe(true);
    expect(monitoringOf(harness).ecg).toMatchObject({
      beats: [],
      hrBpm: undefined,
      hrReady: false,
    });
  });

  it("L15-ECG-013 shows no signal state before a patient is known", () => {
    const harness = startMachine();
    powerOn(harness);
    expect(shownMessages(harness)).toEqual([]);
  });
});
