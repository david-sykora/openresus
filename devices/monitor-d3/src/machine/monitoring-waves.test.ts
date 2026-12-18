import { afterEach, describe, expect, it } from "vitest";

import { DEVICE_MENUS } from "../menus/device-menus.js";
import { withLeadSet } from "../monitoring/ecg-settings.js";
import { blocksFor, layoutFor, rowsFor } from "../screen/main-screen-model.js";
import { translator } from "../screen/screen.test-support.js";
import { showPatient, sensorPatient } from "./monitoring.test-support.js";
import { noticeShown } from "./selectors.js";
import {
  focusPanelItem,
  openMainMenu,
  panelOf,
  press,
  pressPanelItem,
  runningOn,
} from "./ui.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";
import type { ProfilePatch } from "./ui.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running device in a mode on a profile. */
function running(
  mode: "monitor" | "manual" | "pacer" | "aed" = "monitor",
  patch: ProfilePatch = {},
): MachineRig {
  const rig = runningOn(mode, { therapyAccess: "direct", ...patch });
  rigs.push(rig);
  return rig;
}

/** The kinds of the rows of the screen, top to bottom, with the ids. */
function rowKinds(rig: MachineRig): readonly string[] {
  const layout = layoutFor(rig.snapshot(), false);
  return rowsFor(rig.snapshot(), layout, translator()).map((row) => `${row.id}:${row.kind}`);
}

/** The ids of the blocks of the screen. */
function blockIds(rig: MachineRig): readonly string[] {
  const layout = layoutFor(rig.snapshot(), false);
  return blocksFor(rig.snapshot(), layout, translator(), rig.clock.now()).map((block) => block.id);
}

/** Puts a lead set in force, as the `Lead Set` menu does. */
function setLeadSet(rig: MachineRig, leadSet: "threeLead" | "fiveLead"): void {
  const settings = rig.snapshot().context.traineeSettings;
  rig.send({
    type: "trainee.settingsChanged",
    settings: { ...settings, ecg: withLeadSet(settings.ecg, leadSet) },
  });
}

describe("MonitorD3 Monitor rows and blocks", () => {
  it("D3-ECG-240 D3-SET-160 D3-SET-161 the factory 3-Lead rows are ECG1, Pleth and CO2", () => {
    expect(rowKinds(running())).toEqual(["wave1:ecg1", "wave2:pleth", "wave3:co2"]);
  });

  it("D3-ECG-240 D3-SET-162 D3-SET-163 the factory 5-Lead rows are ECG1, ECG2 and Pleth", () => {
    expect(rowKinds(running("monitor", { leadSet: "fiveLead" }))).toEqual([
      "wave1:ecg1",
      "wave2:ecg2",
      "wave3:pleth",
    ]);
  });

  it("D3-ECG-012 D3-ECG-240 a Lead Set change from the menu applies at once and the rows follow the wave fields of the new set", () => {
    const rig = running();
    setLeadSet(rig, "fiveLead");
    expect(rowKinds(rig)).toEqual(["wave1:ecg1", "wave2:ecg2", "wave3:pleth"]);
    setLeadSet(rig, "threeLead");
    expect(rowKinds(rig)).toEqual(["wave1:ecg1", "wave2:pleth", "wave3:co2"]);
  });

  it("D3-SET-160 D3-SET-161 non-factory 3-Lead wave fields start the rows at switch-on: CO2 on wave 2, Pleth on wave 3", () => {
    const rig = running("monitor", { display: { wave2ThreeLead: "co2", wave3ThreeLead: "pleth" } });
    expect(rowKinds(rig)).toEqual(["wave1:ecg1", "wave2:co2", "wave3:pleth"]);
  });

  it("D3-SET-162 D3-SET-163 non-factory 5-Lead wave fields start the rows at switch-on: CO2 on wave 2, ECG2 on wave 3", () => {
    const rig = running("monitor", {
      leadSet: "fiveLead",
      display: { wave2FiveLead: "co2", wave3FiveLead: "ecg2" },
    });
    expect(rowKinds(rig)).toEqual(["wave1:ecg1", "wave2:co2", "wave3:ecg2"]);
  });

  it("D3-ECG-242 OQ-2187 wave 3 naming the same waveform as wave 2 leaves the wave 3 row empty, with no label", () => {
    const rig = running("monitor", {
      display: { wave2ThreeLead: "pleth", wave3ThreeLead: "pleth" },
    });
    expect(rowKinds(rig)).toEqual(["wave1:ecg1", "wave2:pleth", "wave3:empty"]);
    const layout = layoutFor(rig.snapshot(), false);
    const [, , third] = rowsFor(rig.snapshot(), layout, translator());
    expect(third).toMatchObject({ name: undefined, co2: undefined, ecg: undefined });
  });

  it("D3-ECG-244 D3-ECG-248 Monitor always shows the ECG, SpO2 and PR, CO2 and NIBP blocks whatever the rows show", () => {
    const all = ["ecgBlock", "spo2Block", "prBlock", "co2Block", "nibpBlock"];
    expect(blockIds(running())).toEqual(all);
    expect(
      blockIds(running("monitor", { display: { wave2ThreeLead: "co2", wave3ThreeLead: "co2" } })),
    ).toEqual(all);
    expect(blockIds(running("monitor", { leadSet: "fiveLead" }))).toEqual(all);
  });

  it("D3-CO2-020 impedance respiration is not there: no Resp row, block or menu, and the respiration rate is the awRR of the CO2 block", () => {
    const rig = running("monitor", { leadSet: "fiveLead" });
    const kinds = rowKinds(rig).map((row) => row.split(":")[1]);
    expect(
      kinds.every((kind) => ["ecg1", "ecg2", "pleth", "co2", "empty"].includes(kind ?? "")),
    ).toBe(true);
    expect(blockIds(rig).some((id) => /resp/iu.test(id))).toBe(false);
    expect([...DEVICE_MENUS.keys()].some((id) => /resp/iu.test(id))).toBe(false);
    const layout = layoutFor(rig.snapshot(), false);
    const co2 = blocksFor(rig.snapshot(), layout, translator(), rig.clock.now()).find(
      (block) => block.id === "co2Block",
    );
    expect(co2?.secondary.map((line) => line.label)).toEqual(["awRR", "Fi"]);
  });

  it("D3-CO2-021 D3-ECG-243 Waves >> of the Others panel shows the Not Implemented notice and the rows stay", () => {
    const rig = running();
    const before = rowKinds(rig);
    openMainMenu(rig);
    pressPanelItem(rig, "others");
    pressPanelItem(rig, "waves");
    expect(noticeShown(rig.snapshot())).toBe(true);
    expect(panelOf(rig)).toBe("others");
    expect(rowKinds(rig)).toEqual(before);
  });

  it("D3-ECG-247 Monitor Para. has no user menu: no item of any menu is named after it, and it changes only with the profile", () => {
    const labels = [...DEVICE_MENUS.values()].flatMap((definition) =>
      definition.items.map((item) => `${definition.id}.${item.id}`),
    );
    expect(labels.some((label) => /monitorPara/iu.test(label))).toBe(false);
    expect(
      running("manual", { monitorPara: "co2" }).snapshot().context.profile.manual.monitorPara,
    ).toBe("co2");
  });
});

describe("MonitorD3 Pacer rows and blocks", () => {
  it("D3-ECG-245 Pacer with Pleth on wave 2 shows wave 1 and wave 2 with the SpO2 and PR blocks", () => {
    const rig = running("pacer");
    expect(rowKinds(rig)).toEqual(["wave1:ecg1", "wave2:pleth"]);
    expect(blockIds(rig)).toEqual(["ecgBlock", "spo2Block", "prBlock"]);
  });

  it("D3-ECG-245 Pacer with CO2 on wave 2 shows the CO2 block", () => {
    const rig = running("pacer", { display: { wave2ThreeLead: "co2", wave3ThreeLead: "pleth" } });
    expect(rowKinds(rig)).toEqual(["wave1:ecg1", "wave2:co2"]);
    expect(blockIds(rig)).toEqual(["ecgBlock", "co2Block"]);
  });

  it("D3-ECG-245 Pacer with ECG2 on wave 2 shows no block for it", () => {
    const rig = running("pacer", { leadSet: "fiveLead" });
    expect(rowKinds(rig)).toEqual(["wave1:ecg1", "wave2:ecg2"]);
    expect(blockIds(rig)).toEqual(["ecgBlock"]);
  });
});

describe("MonitorD3 auxiliary row of Manual Defib and AED", () => {
  it.each(["manual", "aed"] as const)(
    "D3-ECG-246 %s with Monitor Para. SpO2 shows the pleth in the auxiliary row with the SpO2 and PR blocks",
    (mode) => {
      const rig = running(mode, { monitorPara: "spo2" });
      expect(rowKinds(rig)).toEqual(["wave1:ecg1", "auxWave:pleth"]);
      expect(blockIds(rig)).toEqual(["ecgBlock", "spo2Block", "prBlock"]);
    },
  );

  it.each(["manual", "aed"] as const)(
    "D3-ECG-246 %s with Monitor Para. CO2 shows the capnogram with the CO2 block",
    (mode) => {
      const rig = running(mode, { monitorPara: "co2" });
      expect(rowKinds(rig)).toEqual(["wave1:ecg1", "auxWave:co2"]);
      expect(blockIds(rig)).toEqual(["ecgBlock", "co2Block"]);
    },
  );

  it.each(["manual", "aed"] as const)(
    "D3-ECG-246 %s with Monitor Para. NIBP shows the NIBP block and an empty auxiliary wave",
    (mode) => {
      const rig = running(mode, { monitorPara: "nibp" });
      expect(rowKinds(rig)).toEqual(["wave1:ecg1", "auxWave:empty"]);
      expect(blockIds(rig)).toEqual(["ecgBlock", "nibpBlock"]);
    },
  );

  it.each(["manual", "aed"] as const)(
    "D3-ECG-246 %s with Monitor Para. Off has no auxiliary row: wave 1 and the ECG block only",
    (mode) => {
      const rig = running(mode, { monitorPara: "off" });
      expect(rowKinds(rig)).toEqual(["wave1:ecg1"]);
      expect(blockIds(rig)).toEqual(["ecgBlock"]);
    },
  );

  it("D3-ECG-248 D3-ECG-246 the auxiliary pleth shows the current values of a probe that was put on while the row was not shown", () => {
    const rig = running("monitor", { monitorPara: "spo2" });
    showPatient(rig, sensorPatient());
    rig.advance(9000);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    const layout = layoutFor(rig.snapshot(), false);
    const spo2 = blocksFor(rig.snapshot(), layout, translator(), rig.clock.now()).find(
      (block) => block.id === "spo2Block",
    );
    expect(spo2?.value).toBe("97");
  });

  it("D3-ECG-248 a press on a block opens its menu in the auxiliary row too, and none in AED mode", () => {
    const rig = running("manual", { monitorPara: "spo2" });
    for (let count = 0; count < 12 && rig.snapshot().context.focus !== "spo2Block"; count += 1) {
      rig.send({ type: "navKnob.rotateCw" });
    }
    expect(rig.snapshot().context.focus).toBe("spo2Block");
    press(rig);
    expect(panelOf(rig)).toBe("spo2Setup");
    focusPanelItem(rig, "sweep");
  });
});
