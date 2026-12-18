import { describe, expect, it } from "vitest";

import { monitorC3FactoryProfile } from "@openresus/protocol";
import type { EcgLeadSet, ElectrodeId, MonitorC3Mode, PatientSnapshot } from "@openresus/protocol";

import { freshMonitoring } from "./channel-state.js";
import { onLeadOffTimer, reconcileEcg } from "./ecg-channel.js";
import { patientWith } from "./fixtures.test-support.js";

import type { ChannelEffect } from "./channel-effects.js";
import type { EcgChannel } from "./channel-state.js";
import type { EcgInput } from "./ecg-channel.js";
import type { SourceEvent } from "./ecg-source.js";

/** The ECG channel at a fresh switch-on. */
function fresh(): EcgChannel {
  return freshMonitoring(monitorC3FactoryProfile).ecg;
}

function input(
  patient: PatientSnapshot | undefined,
  nowMs: number,
  mode: MonitorC3Mode = "monitoring",
  pacerActive = false,
): EcgInput {
  return { patient, mode, setup: monitorC3FactoryProfile, nowMs, pacerActive };
}

/** What is on the patient in a test. */
interface Attached {
  readonly pads?: boolean;
  readonly set?: EcgLeadSet;
  readonly off?: readonly ElectrodeId[];
}

function patientOn(options: Attached = {}): PatientSnapshot {
  return patientWith({
    attachments: {
      pads: options.pads ?? false,
      ecgLeads: { set: options.set ?? "none", off: [...(options.off ?? [])] },
    },
  });
}

/** The result of a step of the ECG channel. */
interface Stepped {
  readonly state: EcgChannel;
  readonly effects: readonly ChannelEffect[];
}

function step(
  state: EcgChannel,
  patient: PatientSnapshot | undefined,
  nowMs: number,
  change: SourceEvent = "updated",
  mode: MonitorC3Mode = "monitoring",
): Stepped {
  return reconcileEcg(state, input(patient, nowMs, mode), change);
}

function timerOf(effects: readonly ChannelEffect[], name: string): number | undefined | "none" {
  const found = effects.filter((effect) => effect.kind === "timer" && effect.name === name).at(-1);
  return found?.kind === "timer" ? found.delayMs : "none";
}

describe("sources of the auto lead", () => {
  it("C3-ECG-003 EC01 starts with the label DEauto and no valid ECG, and shows DE once the pads are on", () => {
    expect(fresh().auto).toBe("none");
    expect(fresh().label).toBe("de");
    const result = step(fresh(), patientOn({ pads: true }), 0);
    expect(result.state.auto).toBe("de");
    expect(result.state.label).toBe("de");
    expect(result.effects).toContainEqual({ kind: "raise", event: "ecg.sourceSensed" });
  });

  it("C3-ECG-003 EC02 shows II and the label IIauto when only the 4-pole cable is valid", () => {
    const result = step(fresh(), patientOn({ set: "limb5" }), 0);
    expect(result.state.auto).toBe("ii");
    expect(result.state.label).toBe("ii");
  });

  it("C3-ECG-003 EC05 keeps the label of the last source when it is lost and no other is valid", () => {
    const shown = step(fresh(), patientOn({ pads: true }), 0).state;
    const lost = step(shown, patientOn(), 5000, "padsOff");
    expect(lost.state.auto).toBe("lost");
    expect(lost.state.label).toBe("de");
    expect(lost.effects).toContainEqual({ kind: "raise", event: "ecg.sourceLost" });
  });

  it("C3-ECG-003 EC06 takes a source again after a loss, DE before II", () => {
    const shown = step(fresh(), patientOn({ pads: true }), 0).state;
    const lost = step(shown, patientOn(), 1000, "padsOff").state;
    const again = step(lost, patientOn({ set: "limb5", pads: true }), 2000);
    expect(again.state.auto).toBe("de");
    const iiAgain = step(lost, patientOn({ set: "limb5" }), 2000);
    expect(iiAgain.state.auto).toBe("ii");
    expect(iiAgain.state.label).toBe("ii");
  });

  it("C3-ECG-003 EC04 changes to II when the pads come off and lead II is valid, and back to DE when they are put on", () => {
    const shown = step(fresh(), patientOn({ pads: true, set: "limb5" }), 0).state;
    expect(shown.auto).toBe("de");
    const toIi = step(shown, patientOn({ set: "limb5" }), 1000, "padsOff");
    expect(toIi.state.auto).toBe("ii");
    expect(toIi.state.label).toBe("ii");
    const back = step(toIi.state, patientOn({ pads: true, set: "limb5" }), 2000, "padsOn");
    expect(back.state.auto).toBe("de");
  });

  it("C3-ECG-003 OQ-639 keeps IIauto when lead II is connected while DE is shown only after DE becomes valid", () => {
    const ii = step(fresh(), patientOn({ set: "limb5" }), 0).state;
    const connected = step(ii, patientOn({ set: "limb5", pads: true }), 1000, "updated");
    expect(connected.state.auto).toBe("ii");
  });

  it("C3-ECG-003 EC26 prefers lead II in pacer mode and EC27 goes to DE when lead II is lost there", () => {
    const patient = patientOn({ pads: true, set: "limb5" });
    const de = step(fresh(), patient, 0, "updated", "monitoring").state;
    expect(de.auto).toBe("de");
    const pacer = step(de, patient, 1000, "enterPacer", "pacer");
    expect(pacer.state.auto).toBe("ii");
    const lostIi = step(
      pacer.state,
      patientOn({ pads: true, set: "limb5", off: ["RA"] }),
      2000,
      "leadOff",
      "pacer",
    );
    expect(lostIi.state.auto).toBe("de");
  });
});

describe("the validity of the upper curve and the HR", () => {
  it("C3-ECG-018 EC16 starts the first-value timer of 5 s when the upper lead becomes valid", () => {
    const result = step(fresh(), patientOn({ pads: true }), 0);
    expect(result.state.upperValid).toBe(true);
    expect(result.state.hrState).toBe("pending");
    expect(timerOf(result.effects, "hrFirst")).toBe(5000);
  });

  it("C3-ECG-017 EC18 clears the HR and its intervals when the upper lead is lost", () => {
    const shown = {
      ...step(fresh(), patientOn({ pads: true }), 0).state,
      hrState: "value" as const,
      hr: 72,
      beats: [0, 800],
    };
    const lost = step(shown, patientOn(), 3000, "padsOff");
    expect(lost.state).toMatchObject({
      upperValid: false,
      hrState: "none",
      hr: undefined,
      beats: [],
    });
    expect(timerOf(lost.effects, "hrFirst")).toBeUndefined();
    expect(timerOf(lost.effects, "hrNoBeat")).toBeUndefined();
  });

  it("C3-ECG-017 follows the validity of a fixed lead in curve field 1, not the auto lead", () => {
    const state: EcgChannel = { ...fresh(), leads: { curve1: "III", curve2: "III" } };
    const rightArmOff = patientOn({ pads: true, set: "limb5", off: ["RA"] });
    const result = step(state, rightArmOff, 0);
    expect(result.state.upperValid).toBe(true);
    const leftArmOff = step(state, patientOn({ pads: true, set: "limb5", off: ["LA"] }), 0);
    expect(leftArmOff.state.upperValid).toBe(false);
  });

  it("C3-ECG-004 EC24 uses the auto lead for curve field 1 in AED mode whatever lead was chosen", () => {
    const state: EcgChannel = { ...fresh(), leads: { curve1: "III", curve2: "III" } };
    const onlyPads = patientOn({ pads: true });
    expect(step(state, onlyPads, 0, "updated", "monitoring").state.upperValid).toBe(false);
    expect(step(state, onlyPads, 0, "updated", "aed").state.upperValid).toBe(true);
  });
});

describe("the no-signal line", () => {
  it("C3-ECG-013 OQ-678 starts without a signal at switch-on and shows the trace from the left edge once a lead is valid (EC08)", () => {
    expect(fresh().signal.curve1.off).toBe(true);
    const result = step(fresh(), patientOn({ pads: true, set: "limb5" }), 4000);
    expect(result.state.signal.curve1).toEqual({ lostSince: undefined, off: false });
    expect(result.state.traceFrom.curve1).toBe(4000);
    expect(result.state.signal.curve2.off).toBe(false);
  });

  it("C3-ECG-013 OQ-587 EC07 shows the no-signal line 1 s after the lead is lost", () => {
    const valid = step(fresh(), patientOn({ set: "limb5" }), 0).state;
    const lost = step(valid, patientOn({ set: "limb5", off: ["RA"] }), 10_000, "leadOff");
    expect(lost.state.signal.curve1.lostSince).toBe(10_000);
    expect(lost.state.signal.curve1.off).toBe(false);
    expect(lost.state.signal.curve2.off).toBe(false);
    expect(timerOf(lost.effects, "leadOff")).toBe(1000);
    const late = onLeadOffTimer(
      lost.state,
      input(patientOn({ set: "limb5", off: ["RA"] }), 11_000),
    );
    expect(late.state.signal.curve1.off).toBe(true);
    expect(timerOf(late.effects, "leadOff")).toBeUndefined();
  });

  it("C3-ECG-013 shows no no-signal line when the electrode is back within 1 s", () => {
    const valid = step(fresh(), patientOn({ set: "limb5" }), 0).state;
    const lost = step(valid, patientOn({ set: "limb5", off: ["RA"] }), 10_000, "leadOff").state;
    const back = step(lost, patientOn({ set: "limb5" }), 10_500, "leadOn");
    expect(back.state.signal.curve1).toEqual({ lostSince: undefined, off: false });
    expect(timerOf(back.effects, "leadOff")).toBeUndefined();
  });

  it("C3-ECG-020 shows the no-signal line from the sweep position when the pads come off while DE is shown and no other source is valid", () => {
    const de = step(fresh(), patientOn({ pads: true }), 0).state;
    const lost = step(de, patientOn(), 20_000, "padsOff");
    expect(lost.state.signal.curve1.lostSince).toBe(20_000);
    expect(lost.state.auto).toBe("lost");
  });

  it("C3-ECG-014 gives curve field 2 (lead III) its own validity", () => {
    const valid = step(fresh(), patientOn({ set: "limb5" }), 0).state;
    const leftLegOff = step(valid, patientOn({ set: "limb5", off: ["LL"] }), 5000, "leadOff");
    expect(leftLegOff.state.signal.curve2.lostSince).toBe(5000);
    expect(leftLegOff.state.signal.curve1.lostSince).toBe(5000);
    const leftArmOff = step(valid, patientOn({ set: "limb5", off: ["LA"] }), 5000, "leadOff");
    expect(leftArmOff.state.signal.curve1.lostSince).toBeUndefined();
    expect(leftArmOff.state.signal.curve2.lostSince).toBe(5000);
  });

  it("C3-ECG-005 looks at curve field 1 only in the pacer view, where curve field 2 shows CO2", () => {
    const valid = step(fresh(), patientOn({ set: "limb5" }), 0, "updated", "pacer").state;
    const lost = step(valid, patientOn({ set: "limb5", off: ["LA"] }), 5000, "leadOff", "pacer");
    expect(lost.state.signal.curve2.lostSince).toBeUndefined();
  });
});

describe("the lead-off texts", () => {
  it("C3-ECG-019 OQ-596 shows no text while the cable has not delivered a valid limb lead", () => {
    const result = step(fresh(), patientOn({ set: "limb5", off: ["RA", "LA"] }), 0);
    expect(result.state.limbSeen).toBe(false);
    expect(result.state.textsPending).toEqual([]);
    const none = step(fresh(), patientOn({ set: "none" }), 0);
    expect(none.state.textsPending).toEqual([]);
  });

  it("C3-ECG-019 arms the texts as soon as one limb lead is valid, also with one electrode off", () => {
    const result = step(fresh(), patientOn({ set: "limb5", off: ["RA"] }), 0);
    expect(result.state.limbSeen).toBe(true);
    expect(result.state.textsPending).toMatchObject([{ key: "ecgElectrodeLoose", electrode: "R" }]);
  });

  it("C3-ECG-019 EC10 shows `ECG electrode R loose` 1 s after an electrode comes off, once a limb lead was valid", () => {
    const armed = step(fresh(), patientOn({ set: "limb5" }), 0).state;
    expect(armed.limbSeen).toBe(true);
    const off = step(armed, patientOn({ set: "limb5", off: ["RA"] }), 10_000, "leadOff");
    expect(off.state.texts).toEqual([]);
    expect(off.state.textsPending).toMatchObject([{ key: "ecgElectrodeLoose", electrode: "R" }]);
    expect(timerOf(off.effects, "leadOff")).toBe(1000);
    const shown = onLeadOffTimer(
      off.state,
      input(patientOn({ set: "limb5", off: ["RA"] }), 11_000),
    );
    expect(shown.state.texts).toEqual([{ key: "ecgElectrodeLoose", electrode: "R" }]);
    expect(shown.effects).toContainEqual({
      kind: "message",
      add: true,
      key: "ecgElectrodeLoose",
      params: { x: "R" },
    });
  });

  it("C3-ECG-019 removes a text in the frame its condition ends", () => {
    const armed = step(fresh(), patientOn({ set: "limb5" }), 0).state;
    const off = step(armed, patientOn({ set: "limb5", off: ["RA"] }), 10_000, "leadOff").state;
    const shown = onLeadOffTimer(
      off,
      input(patientOn({ set: "limb5", off: ["RA"] }), 11_000),
    ).state;
    const back = step(shown, patientOn({ set: "limb5" }), 12_000, "leadOn");
    expect(back.state.texts).toEqual([]);
    expect(back.effects).toContainEqual({ kind: "message", add: false, key: "ecgElectrodeLoose" });
  });

  it("C3-ECG-019 OQ-679 EC10 replaces the text of one electrode by `ECG electrodes loose` when a second one comes off, the new text 1 s later", () => {
    const armed = step(fresh(), patientOn({ set: "limb5" }), 0).state;
    const one = patientOn({ set: "limb5", off: ["RA"] });
    const shownOne = onLeadOffTimer(
      step(armed, one, 10_000, "leadOff").state,
      input(one, 11_000),
    ).state;
    const two = patientOn({ set: "limb5", off: ["RA", "LA"] });
    const second = step(shownOne, two, 12_000, "leadOff");
    expect(second.state.texts).toEqual([]);
    expect(second.effects).toContainEqual({
      kind: "message",
      add: false,
      key: "ecgElectrodeLoose",
    });
    expect(second.state.textsPending).toMatchObject([{ key: "ecgElectrodesLoose", electrode: "" }]);
    const shownTwo = onLeadOffTimer(second.state, input(two, 13_000));
    expect(shownTwo.state.texts).toEqual([{ key: "ecgElectrodesLoose", electrode: "" }]);
  });

  it("C3-ECG-019 EC11 EC12 shows `ECG cable (4-pole) loose` 1 s after the lead set becomes none and removes it when the cable is back", () => {
    const armed = step(fresh(), patientOn({ set: "limb5" }), 0).state;
    const gone = patientOn({ set: "none" });
    const off = step(armed, gone, 10_000, "ecgCableOff");
    expect(off.state.textsPending).toMatchObject([{ key: "ecgCable4Loose", electrode: "" }]);
    const shown = onLeadOffTimer(off.state, input(gone, 11_000)).state;
    expect(shown.texts).toEqual([{ key: "ecgCable4Loose", electrode: "" }]);
    const back = step(shown, patientOn({ set: "limb5" }), 12_000, "ecgCableOn");
    expect(back.state.texts).toEqual([]);
    expect(back.effects).toContainEqual({ kind: "message", add: false, key: "ecgCable4Loose" });
  });

  it("C3-ECG-019 EC13 EC14 shows `ECG cable (6-pole) loose` when twelveLead becomes a limb set after a valid chest lead", () => {
    const armed = step(fresh(), patientOn({ set: "twelveLead" }), 0).state;
    expect(armed.chestSeen).toBe(true);
    const limb = patientOn({ set: "limb5" });
    const off = step(armed, limb, 10_000);
    expect(off.state.textsPending).toMatchObject([{ key: "ecgCable6Loose", electrode: "" }]);
    const shown = onLeadOffTimer(off.state, input(limb, 11_000)).state;
    const back = step(shown, patientOn({ set: "twelveLead" }), 12_000);
    expect(back.state.texts).toEqual([]);
    expect(back.effects).toContainEqual({ kind: "message", add: false, key: "ecgCable6Loose" });
  });

  it("C3-ECG-019 keeps the 1 s of a pending text when nothing else changed", () => {
    const armed = step(fresh(), patientOn({ set: "limb5" }), 0).state;
    const off = patientOn({ set: "limb5", off: ["RA"] });
    const first = step(armed, off, 10_000, "leadOff");
    const second = step(first.state, off, 10_400, "updated");
    expect(second.state.textsPending.at(0)?.since).toBe(10_000);
    expect(timerOf(second.effects, "leadOff")).toBe(600);
  });

  it("C3-ECG-019 OQ-679 gives each text its own 1 s: a second condition does not delay a text that is waiting", () => {
    const armed = step(fresh(), patientOn({ set: "twelveLead" }), 0).state;
    const first = step(armed, patientOn({ set: "twelveLead", off: ["RA"] }), 10_000, "leadOff");
    const limb = patientOn({ set: "limb5", off: ["RA"] });
    const second = step(first.state, limb, 10_500, "updated");
    expect(second.state.textsPending.map((text) => [text.key, text.since])).toEqual([
      ["ecgElectrodeLoose", 10_000],
      ["ecgCable6Loose", 10_500],
    ]);
    expect(timerOf(second.effects, "leadOff")).toBe(500);
    const firstShown = onLeadOffTimer(second.state, input(limb, 11_000));
    expect(firstShown.state.texts).toEqual([{ key: "ecgElectrodeLoose", electrode: "R" }]);
    expect(firstShown.state.textsPending.map((text) => text.key)).toEqual(["ecgCable6Loose"]);
    expect(firstShown.effects).toContainEqual({
      kind: "message",
      add: true,
      key: "ecgElectrodeLoose",
      params: { x: "R" },
    });
    expect(timerOf(firstShown.effects, "leadOff")).toBe(500);
    const both = onLeadOffTimer(firstShown.state, input(limb, 11_500));
    expect(both.state.texts.map((text) => text.key)).toEqual([
      "ecgElectrodeLoose",
      "ecgCable6Loose",
    ]);
  });

  it("C3-ECG-031 names the electrode with the letters of the colour code RA of the setup profile", () => {
    const code2 = {
      ...monitorC3FactoryProfile,
      ecg: { ...monitorC3FactoryProfile.ecg, electrodeCode: "code2" as const },
    };
    const armed = reconcileEcg(
      fresh(),
      { ...input(patientOn({ set: "limb5" }), 0), setup: code2 },
      "updated",
    ).state;
    const off = reconcileEcg(
      armed,
      { ...input(patientOn({ set: "limb5", off: ["LL"] }), 10_000), setup: code2 },
      "leadOff",
    );
    expect(off.state.textsPending).toMatchObject([{ key: "ecgElectrodeLoose", electrode: "LL" }]);
  });
});

describe("the start of the pacer spikes of a curve", () => {
  it("C3-PAC-048 the spikes count from the moment the auto lead stops showing the pads lead", () => {
    const pads = step(fresh(), patientOn({ pads: true }), 1000).state;
    expect(pads.spikes.curve1).toEqual({ pads: true, from: 0 });
    const toIi = step(pads, patientOn({ set: "limb5" }), 5000, "padsOff").state;
    expect(toIi.label).toBe("ii");
    expect(toIi.spikes.curve1).toEqual({ pads: false, from: 5000 });
  });

  it("C3-PAC-048 a return to the pads lead keeps the start and the next return to lead II moves it", () => {
    const pads = step(fresh(), patientOn({ pads: true }), 1000).state;
    const toIi = step(pads, patientOn({ set: "limb5" }), 2000, "padsOff").state;
    const toDe = step(toIi, patientOn({ pads: true, set: "limb5" }), 3000, "padsOn").state;
    expect(toDe.label).toBe("de");
    expect(toDe.spikes.curve1).toEqual({ pads: true, from: 2000 });
    const again = step(toDe, patientOn({ set: "limb5" }), 7000, "padsOff").state;
    expect(again.spikes.curve1).toEqual({ pads: false, from: 7000 });
  });

  it("C3-PAC-048 a fixed lead that is not the pads lead never moves the start of its curve", () => {
    const pads = step(fresh(), patientOn({ pads: true }), 1000).state;
    const toIi = step(pads, patientOn({ set: "limb5" }), 2000, "padsOff").state;
    expect(toIi.spikes.curve2).toEqual({ pads: false, from: 0 });
  });
});
