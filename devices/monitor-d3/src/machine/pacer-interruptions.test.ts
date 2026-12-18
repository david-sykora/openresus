import { afterEach, describe, expect, it } from "vitest";

import { tapKey } from "./manual-rig.test-support.js";
import {
  detents,
  factIdsOf,
  factsOf,
  pacerOf,
  pacerRig,
  pacingChanges,
  pressKnob,
  showPatient,
  softWords,
  startPacing,
  statusKeyOf,
} from "./pacer-rig.test-support.js";
import { pacerAlarmFactsIn } from "./pacer-selectors.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  rigs.splice(0).forEach((rig) => {
    rig.stop();
  });
});

/** A Pacer mode rig that the test stops at the end. */
function made(options: Parameters<typeof pacerRig>[0] = {}): MachineRig {
  const rig = pacerRig(options);
  rigs.push(rig);
  return rig;
}

/** The cable of the instructor condition. */
function cable(rig: MachineRig, connected: boolean): void {
  rig.send({ type: "server.setTherapyCable", connected, source: "instructor" });
}

/** The ECG cable on the patient with the electrodes that are off. */
function ecgOff(rig: MachineRig, off: readonly ("RA" | "LL")[]): void {
  showPatient(rig, { attachments: { pads: true, ecgLeads: { set: "limb3", off: [...off] } } });
}

/** The `on` values of the `pacingChanged` actions. */
function onValues(rig: MachineRig): readonly boolean[] {
  return pacingChanges(rig).map((change) => change.on);
}

describe("MonitorD3 pacing interruptions", () => {
  it("D3-PAC-047 the pads cable unplugged while pacing stops pacing, shows Connect Pads Cable and raises padsCableOff", () => {
    const rig = made();
    startPacing(rig);
    rig.advance(500);
    const at = rig.clock.now();
    cable(rig, false);
    expect(pacerOf(rig).running).toBe(false);
    expect(statusKeyOf(rig)).toBe("connectPadsCable");
    expect(softWords(rig)).toEqual([undefined, undefined, "alarmReset"]);
    expect(factsOf(rig)).toEqual([{ id: "padsCableOff", raisedAtMs: at }]);
    expect(onValues(rig)).toEqual([true, false]);
  });

  it("D3-PAC-047 D3-PAC-051 plugging the cable in ends padsCableOff, the status empties, Start Pacing appears and pacing stays stopped", () => {
    const rig = made();
    startPacing(rig);
    cable(rig, false);
    cable(rig, true);
    expect(factIdsOf(rig)).toEqual([]);
    expect(statusKeyOf(rig)).toBeUndefined();
    expect(softWords(rig)).toEqual(["startPacing", undefined, "alarmReset"]);
    rig.advance(10_000);
    expect(pacerOf(rig).running).toBe(false);
    expect(onValues(rig)).toEqual([true, false]);
  });

  it("D3-PAC-048 the pads off while pacing stop pacing, show Apply Pads and raise padsOff with pacerStoppedAbnormally", () => {
    const rig = made();
    startPacing(rig);
    showPatient(rig, { attachments: { pads: false } });
    expect(pacerOf(rig).running).toBe(false);
    expect(statusKeyOf(rig)).toBe("applyPads");
    expect(softWords(rig)[0]).toBeUndefined();
    expect(factIdsOf(rig)).toEqual(["padsOff", "pacerStoppedAbnormally"]);
    expect(onValues(rig)).toEqual([true, false]);
  });

  it("D3-PAC-049 D3-PAC-051 the pads on again end padsOff, pacerStoppedAbnormally stays, pacing stays stopped, and Start Pacing ends it", () => {
    const rig = made();
    startPacing(rig);
    showPatient(rig, { attachments: { pads: false } });
    showPatient(rig, { attachments: { pads: true } });
    expect(factIdsOf(rig)).toEqual(["pacerStoppedAbnormally"]);
    expect(pacerOf(rig).running).toBe(false);
    expect(statusKeyOf(rig)).toBeUndefined();
    expect(softWords(rig)[0]).toBe("startPacing");
    startPacing(rig);
    expect(factIdsOf(rig)).toEqual([]);
    expect(onValues(rig)).toEqual([true, false, true]);
  });

  it("D3-PAC-045 the valid cable ECG lost in Demand Mode stops pacing, shows Apply ECG Electrodes and raises pacerEcgLeadOff", () => {
    const rig = made();
    startPacing(rig);
    ecgOff(rig, ["LL"]);
    expect(pacerOf(rig).running).toBe(false);
    expect(statusKeyOf(rig)).toBe("applyEcgElectrodes");
    expect(softWords(rig)[0]).toBeUndefined();
    expect(factIdsOf(rig)).toEqual(["pacerEcgLeadOff"]);
    expect(onValues(rig)).toEqual([true, false]);
  });

  it("D3-PAC-045 the cable removed counts as the loss of the cable ECG", () => {
    const rig = made();
    startPacing(rig);
    showPatient(rig, { attachments: { pads: true, ecgLeads: { set: "none", off: [] } } });
    expect(factIdsOf(rig)).toEqual(["pacerEcgLeadOff"]);
  });

  it("D3-PAC-045 the cable ECG back ends pacerEcgLeadOff and pacing stays stopped", () => {
    const rig = made();
    startPacing(rig);
    ecgOff(rig, ["LL"]);
    ecgOff(rig, []);
    expect(factIdsOf(rig)).toEqual([]);
    expect(pacerOf(rig).running).toBe(false);
    expect(softWords(rig)[0]).toBe("startPacing");
  });

  it("D3-PAC-045 the lead shown in wave1 decides: an electrode that lead II does not use does not interrupt", () => {
    const rig = made({ patient: { attachments: { ecgLeads: { set: "limb5", off: [] } } } });
    startPacing(rig);
    showPatient(rig, { attachments: { pads: true, ecgLeads: { set: "limb5", off: ["V"] } } });
    expect(pacerOf(rig).running).toBe(true);
  });

  it("D3-PAC-045 Demand Mode confirmed while pacing without a valid cable ECG stops pacing and raises pacerEcgLeadOff", () => {
    const rig = made({ pacer: { defaultMode: "fixed" } });
    ecgOff(rig, ["RA"]);
    startPacing(rig);
    expect(pacerOf(rig).running).toBe(true);
    detents(rig, 1, -1);
    pressKnob(rig);
    detents(rig, 1);
    pressKnob(rig);
    expect(pacerOf(rig)).toMatchObject({ running: false, mode: "demand" });
    expect(factIdsOf(rig)).toEqual(["pacerEcgLeadOff"]);
    expect(statusKeyOf(rig)).toBe("applyEcgElectrodes");
    expect(pacingChanges(rig).at(-1)).toMatchObject({ on: false, mode: "demand" });
  });

  it("D3-PAC-046 Fixed Mode pacing that loses the cable ECG goes on, with no pacer fact and no report", () => {
    const rig = made({ pacer: { defaultMode: "fixed" } });
    startPacing(rig);
    ecgOff(rig, ["LL"]);
    expect(pacerOf(rig).running).toBe(true);
    expect(factIdsOf(rig)).toEqual([]);
    expect(statusKeyOf(rig)).toBe("pacing");
    expect(onValues(rig)).toEqual([true]);
    rig.advance(2000);
    expect(pacerOf(rig).pulses.length).toBeGreaterThan(1);
  });

  it("D3-PAC-050 a condition that is lost while pacing is stopped shows only the status text and raises no fact", () => {
    const rig = made();
    cable(rig, false);
    expect(statusKeyOf(rig)).toBe("connectPadsCable");
    expect(pacerAlarmFactsIn(rig.snapshot().context)).toEqual([]);
    cable(rig, true);
    showPatient(rig, { attachments: { pads: false } });
    expect(statusKeyOf(rig)).toBe("applyPads");
    expect(factIdsOf(rig)).toEqual([]);
    expect(pacingChanges(rig)).toEqual([]);
  });

  it("D3-PAC-049 Stop Pacing raises no fact and a leave of Pacer mode ends every fact", () => {
    const rig = made();
    startPacing(rig);
    startPacing(rig);
    expect(factIdsOf(rig)).toEqual([]);
    startPacing(rig);
    showPatient(rig, { attachments: { pads: false } });
    expect(factIdsOf(rig)).toEqual(["padsOff", "pacerStoppedAbnormally"]);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(factIdsOf(rig)).toEqual([]);
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(factIdsOf(rig)).toEqual([]);
  });

  it("D3-PAC-047 when the cable and the pads are lost together the cable cause is the one raised", () => {
    const rig = made();
    startPacing(rig);
    rig.send({ type: "server.setTherapyCable", connected: false, source: "instructor" });
    showPatient(rig, { attachments: { pads: false } });
    expect(factIdsOf(rig)).toEqual(["padsCableOff"]);
    expect(onValues(rig)).toEqual([true, false]);
  });

  it("D3-PAC-047 an interruption at the exact moment a pulse is due delivers that pulse first, then stops, in the order of the actions", () => {
    const rig = made({ pacer: { defaultMode: "fixed", rate: 60 } });
    // The timer of the test is set first, so it runs before the wake-up of the pacer at the same time.
    rig.clock.setTimeout(() => {
      cable(rig, false);
    }, 1000);
    startPacing(rig);
    const startedAt = rig.clock.now();
    rig.advance(1000);
    expect(pacerOf(rig).pulses.map((pulse) => pulse.atMs - startedAt)).toEqual([0, 1000]);
    expect(pacerOf(rig).running).toBe(false);
    expect(onValues(rig)).toEqual([true, false]);
    rig.advance(5000);
    expect(pacerOf(rig).pulses).toHaveLength(2);
  });

  it("D3-PAC-051 pacing never resumes by itself: after every cause the key has to be pressed", () => {
    const rig = made();
    startPacing(rig);
    ecgOff(rig, ["LL"]);
    ecgOff(rig, []);
    rig.advance(20_000);
    expect(pacerOf(rig).running).toBe(false);
    tapKey(rig, "soft1");
    expect(pacerOf(rig).running).toBe(true);
  });

  it("D3-PAC-052 no text about a fault of the pacer or the defibrillator ever appears: the status is only ever one of the five texts", () => {
    const rig = made();
    const seen = new Set<string | undefined>();
    seen.add(statusKeyOf(rig));
    startPacing(rig);
    seen.add(statusKeyOf(rig));
    cable(rig, false);
    seen.add(statusKeyOf(rig));
    cable(rig, true);
    showPatient(rig, { attachments: { pads: false } });
    seen.add(statusKeyOf(rig));
    ecgOff(rig, ["LL"]);
    seen.add(statusKeyOf(rig));
    expect(
      [...seen].every(
        (key) =>
          key === undefined ||
          [
            "connectPadsCable",
            "applyPads",
            "applyEcgElectrodes",
            "pacing",
            "fourToOnePacing",
          ].includes(key),
      ),
    ).toBe(true);
  });
});
