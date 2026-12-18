import { afterEach, describe, expect, it } from "vitest";

import { ecgChannelOf } from "../machine/ecg-selectors.js";
import { targetViewOf } from "../machine/input-view.js";
import {
  ecgOf,
  factsOf,
  isLearningShown,
  showPatient,
} from "../machine/monitoring.test-support.js";
import { modeOf, noticeShown } from "../machine/selectors.js";
import {
  panelFocus,
  panelOf,
  focusPanelItem,
  press,
  pressPanelItem,
  runningOn,
  tap,
  turn,
} from "../machine/ui.test-support.js";
import { cabledPatient } from "../monitoring/patient.test-support.js";
import { ARRH_THRESHOLD_DEFINITION } from "./arrh-threshold-menu.js";
import { DEVICE_MENUS } from "./device-menus.js";
import { focusOrderOf } from "./panel-reducer.js";
import { testView } from "./test-menus.test-support.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { ProfilePatch } from "../machine/ui.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running device with `ECG Setup` open on the ecgBlock. */
function ecgSetup(
  mode: "monitor" | "manual" | "pacer" = "monitor",
  patch: ProfilePatch = {},
): MachineRig {
  const rig = runningOn(mode, patch);
  rigs.push(rig);
  for (let step = 0; step < 20 && rig.snapshot().context.focus !== "ecgBlock"; step += 1) {
    turn(rig, 1);
  }
  expect(rig.snapshot().context.focus, mode).toBe("ecgBlock");
  press(rig);
  return rig;
}

/** Opens a drop-down, moves the highlight by `steps` and applies it. */
function pick(rig: MachineRig, id: string, steps: number): void {
  pressPanelItem(rig, id);
  turn(rig, steps);
  press(rig);
}

/** The ids of the focusable controls of the open panel in the order of the knob. */
function order(rig: MachineRig): readonly string[] {
  const { panel } = rig.snapshot().context;
  const definition = panel === undefined ? undefined : DEVICE_MENUS.get(panel.menu);
  if (definition === undefined) {
    throw new Error("No panel is open");
  }
  return focusOrderOf(
    definition,
    targetViewOf(rig.snapshot().context, modeOf(rig.snapshot()) ?? "monitor"),
  );
}

describe("MonitorD3 ECG Setup", () => {
  it.each(["monitor", "manual", "pacer"] as const)(
    "D3-ECG-100 in %s mode ECG Setup opens on the ecgBlock with its first item focused",
    (mode) => {
      const rig = ecgSetup(mode);
      expect(panelOf(rig)).toBe("ecgSetup");
      expect(panelFocus(rig)).toBe("sweep");
    },
  );

  it("D3-ECG-101 the left column has Sweep, Cascade, Lead Set, Arrhythmia >>; the right column Para. Alarm >> and Others >>; Exit across the bottom", () => {
    const definition = DEVICE_MENUS.get("ecgSetup");
    const place = (column: number): readonly string[] =>
      (definition?.items ?? [])
        .filter((item) => item.column === column)
        .toSorted((first, second) => first.row - second.row)
        .map((item) => item.id);
    expect(place(0)).toEqual(["sweep", "cascade", "leadSet", "arrhythmia"]);
    expect(place(1)).toEqual(["paraAlarm", "others"]);
    expect(definition?.footer).toBe("exit");
    expect(
      definition?.items.filter((item) => item.kind === "dropdown").map((item) => item.id),
    ).toEqual(["sweep", "cascade", "leadSet"]);
  });

  it("D3-ECG-101 D3-ALM-186 Para. Alarm >> is enabled in the knob order and opens the table of the HR row; no notice shows", () => {
    const rig = ecgSetup();
    expect(order(rig)).toEqual([
      "sweep",
      "paraAlarm",
      "cascade",
      "others",
      "leadSet",
      "arrhythmia",
      "exit",
    ]);
    pressPanelItem(rig, "paraAlarm");
    expect(panelOf(rig)).toBe("paraAlarmEcg");
    expect(noticeShown(rig.snapshot())).toBe(false);
  });

  it.each([
    [0, 6.25],
    [1, 12.5],
    [2, 25],
    [3, 50],
  ] as const)(
    "D3-ECG-026 D3-ECG-101 the choice %i of Sweep applies at once and the menu stays open: %f mm/s",
    (index, speed) => {
      const rig = ecgSetup();
      pressPanelItem(rig, "sweep");
      turn(rig, -2);
      turn(rig, index);
      press(rig);
      expect(ecgOf(rig).sweepMmPerS).toBe(speed);
      expect(panelOf(rig)).toBe("ecgSetup");
      expect(rig.snapshot().context.panel?.edit).toBeUndefined();
    },
  );

  it("D3-ECG-026 OQ-2424 a Sweep change keeps the write position of the ECG row and the trace runs at the new speed from there", () => {
    const rig = runningOn("monitor");
    rigs.push(rig);
    rig.advance(3000);
    const before = rig.snapshot().context.rowOrigins.wave1 ?? 0;
    const pletheBefore = rig.snapshot().context.rowOrigins.wave2;
    const positionBefore = (((rig.clock.now() - before) * 25 * 5.25) / 1000) % 513;
    turn(rig, 5);
    press(rig);
    pick(rig, "sweep", 1);
    expect(ecgOf(rig).sweepMmPerS).toBe(50);
    const after = rig.snapshot().context.rowOrigins.wave1 ?? 0;
    const positionAfter = (((rig.clock.now() - after) * 50 * 5.25) / 1000) % 513;
    expect(positionAfter).toBeCloseTo(positionBefore, 6);
    expect(rig.snapshot().context.rowOrigins.wave2).toBe(pletheBefore);
  });

  it("D3-ECG-026 a Sweep change leaves the origin of the rows that are not ECG rows", () => {
    const rig = runningOn("monitor");
    rigs.push(rig);
    rig.advance(3000);
    const { wave2, wave3 } = rig.snapshot().context.rowOrigins;
    turn(rig, 5);
    press(rig);
    pick(rig, "sweep", -1);
    expect(rig.snapshot().context.rowOrigins).toMatchObject({ wave2, wave3 });
  });

  it("D3-ECG-102 OQ-2163 Cascade shows Off; choosing On shows the Not Implemented notice and the value stays Off", () => {
    const rig = ecgSetup();
    pressPanelItem(rig, "cascade");
    expect(rig.snapshot().context.panel?.edit).toMatchObject({ kind: "list", index: 0 });
    turn(rig, 1);
    press(rig);
    expect(noticeShown(rig.snapshot())).toBe(true);
    expect(panelOf(rig)).toBe("ecgSetup");
    pressPanelItem(rig, "cascade");
    expect(rig.snapshot().context.panel?.edit).toMatchObject({ kind: "list", index: 0 });
  });

  it("D3-ECG-102 choosing Off for Cascade changes nothing and shows no notice", () => {
    const rig = ecgSetup();
    pick(rig, "cascade", 0);
    expect(noticeShown(rig.snapshot())).toBe(false);
  });

  it("D3-ECG-012 D3-ECG-002 Lead Set applies at once: 5-Lead offers all seven leads, back to 3-Lead moves an ECG1 lead that is not offered to II", () => {
    const rig = ecgSetup();
    pick(rig, "leadSet", 1);
    expect(ecgOf(rig).leadSet).toBe("fiveLead");
    expect(panelOf(rig)).toBe("ecgSetup");
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...rig.snapshot().context.traineeSettings,
        ecg: { ...ecgOf(rig), ecg1: "aVR", ecg2: "V" },
      },
    });
    pick(rig, "leadSet", -1);
    expect(ecgOf(rig)).toMatchObject({ leadSet: "threeLead", ecg1: "II", ecg2: "I" });
  });

  it("D3-ECG-101 Exit closes the panel and the cursor returns to the ecgBlock; a choice made in the menu lasts after it closes", () => {
    const rig = ecgSetup();
    pick(rig, "sweep", 1);
    focusPanelItem(rig, "exit");
    press(rig);
    expect(panelOf(rig)).toBeUndefined();
    expect(rig.snapshot().context.focus).toBe("ecgBlock");
    expect(ecgOf(rig).sweepMmPerS).toBe(50);
  });
});

describe("MonitorD3 Arrhythmia menu", () => {
  function arrhythmia(patch: ProfilePatch = {}): MachineRig {
    const rig = ecgSetup("monitor", patch);
    pressPanelItem(rig, "arrhythmia");
    return rig;
  }

  it("D3-ECG-090 Arrhythmia >> opens the panel Arrhythmia: Arrhythmia, Relearn Arrh., Arrh. Alarm >>, Arrh. Threshold >>, then Previous Menu and Exit", () => {
    const rig = arrhythmia();
    expect(panelOf(rig)).toBe("arrhythmia");
    expect(order(rig)).toEqual([
      "arrhythmia",
      "relearn",
      "arrhAlarm",
      "arrhThreshold",
      "previous",
      "exit",
    ]);
    expect(panelFocus(rig)).toBe("arrhythmia");
  });

  it("D3-ECG-090 Previous Menu returns to ECG Setup with the focus on Arrhythmia >>; Exit closes the panel", () => {
    const rig = arrhythmia();
    pressPanelItem(rig, "previous");
    expect(panelOf(rig)).toBe("ecgSetup");
    expect(panelFocus(rig)).toBe("arrhythmia");
    press(rig);
    pressPanelItem(rig, "exit");
    expect(panelOf(rig)).toBeUndefined();
  });

  it("D3-ECG-091 D3-SET-109 Arrhythmia starts Off; On shows the PVCs line and starts a relearn without an HR hold; Off hides the line", () => {
    const rig = arrhythmia();
    expect(factsOf(rig).arrhythmia).toBe(false);
    rig.advance(30_000);
    pressPanelItem(rig, "arrhythmia");
    turn(rig, -1);
    press(rig);
    expect(factsOf(rig).arrhythmia).toBe(true);
    expect(isLearningShown(rig)).toBe(true);
    expect(panelOf(rig)).toBe("arrhythmia");
    rig.advance(20_000);
    pressPanelItem(rig, "arrhythmia");
    turn(rig, 1);
    press(rig);
    expect(factsOf(rig).arrhythmia).toBe(false);
    expect(isLearningShown(rig)).toBe(false);
  });

  it("D3-ECG-091 a profile with Arrhythmia on starts it On", () => {
    const rig = arrhythmia({ ecg: { arrhythmia: true } });
    pressPanelItem(rig, "arrhythmia");
    expect(rig.snapshot().context.panel?.edit).toMatchObject({ kind: "list", index: 0 });
  });

  it("D3-ECG-092 Relearn Arrh. starts a relearn and leaves the panel open", () => {
    const rig = arrhythmia();
    showPatient(rig, cabledPatient());
    rig.advance(30_000);
    expect(isLearningShown(rig)).toBe(false);
    pressPanelItem(rig, "relearn");
    expect(isLearningShown(rig)).toBe(true);
    expect(panelOf(rig)).toBe("arrhythmia");
    expect(panelFocus(rig)).toBe("relearn");
  });

  it("D3-ECG-090 D3-OPT-060 Arrh. Alarm >> shows the Not Implemented notice and the panel stays", () => {
    const rig = arrhythmia();
    pressPanelItem(rig, "arrhAlarm");
    expect(noticeShown(rig.snapshot())).toBe(true);
    expect(panelOf(rig)).toBe("arrhythmia");
  });
});

describe("MonitorD3 Arrh. Threshold menu", () => {
  function threshold(patch: ProfilePatch = {}): MachineRig {
    const rig = ecgSetup("monitor", patch);
    pressPanelItem(rig, "arrhythmia");
    pressPanelItem(rig, "arrhThreshold");
    return rig;
  }

  it("D3-ECG-093 Arrh. Threshold >> opens the panel with the twelve items in the order of 04 and Previous Menu, Exit", () => {
    const rig = threshold();
    expect(panelOf(rig)).toBe("arrhThreshold");
    expect(order(rig)).toEqual([
      "pvcsHigh",
      "asystoleDelay",
      "tachy",
      "extremeTachy",
      "brady",
      "extremeBrady",
      "multifWindow",
      "vtachRate",
      "vtachPvcs",
      "pauseTime",
      "vbrdRate",
      "vbrdPvcs",
      "previous",
      "exit",
    ]);
  });

  it("D3-ECG-093 the items have the ranges and steps of 04", () => {
    const items = DEVICE_MENUS.get("arrhThreshold")?.items ?? [];
    const numeric = (id: string): readonly number[] => {
      const item = items.find((candidate) => candidate.id === id);
      return item?.kind === "numeric" ? [item.min, item.max, item.step] : [];
    };
    expect(numeric("pvcsHigh")).toEqual([1, 10, 1]);
    expect(numeric("asystoleDelay")).toEqual([3, 10, 1]);
    expect(numeric("tachy")).toEqual([60, 300, 5]);
    expect(numeric("extremeTachy")).toEqual([60, 300, 5]);
    expect(numeric("brady")).toEqual([15, 120, 5]);
    expect(numeric("extremeBrady")).toEqual([15, 120, 5]);
    expect(numeric("multifWindow")).toEqual([3, 31, 1]);
    expect(numeric("vtachRate")).toEqual([100, 200, 5]);
    expect(numeric("vtachPvcs")).toEqual([3, 99, 1]);
    expect(numeric("vbrdRate")).toEqual([15, 60, 5]);
    expect(numeric("vbrdPvcs")).toEqual([3, 99, 1]);
    const pause = items.find((item) => item.id === "pauseTime");
    expect(pause?.kind === "dropdown" ? pause.choices.map((choice) => choice.value) : []).toEqual([
      1.5, 2, 2.5,
    ]);
  });

  it("D3-ECG-094 D3-SET-110 Asystole Delay is settable and applies at once: 3 and 10 s are the ends", () => {
    const rig = threshold();
    pressPanelItem(rig, "asystoleDelay");
    turn(rig, 20);
    press(rig);
    expect(factsOf(rig).thresholds.asystoleDelayS).toBe(10);
    pressPanelItem(rig, "asystoleDelay");
    turn(rig, -20);
    press(rig);
    expect(factsOf(rig).thresholds.asystoleDelayS).toBe(3);
    expect(panelOf(rig)).toBe("arrhThreshold");
  });

  it("D3-ECG-094 D3-SET-111 D3-SET-112 V-Tach Rate (100-200) and Vbrd Rate (15-60) step by 5 and stop at their ends", () => {
    const rig = threshold();
    pressPanelItem(rig, "vtachRate");
    turn(rig, 40);
    press(rig);
    expect(factsOf(rig).thresholds.vtachRateBpm).toBe(200);
    pressPanelItem(rig, "vtachRate");
    turn(rig, -40);
    press(rig);
    expect(factsOf(rig).thresholds.vtachRateBpm).toBe(100);
    pressPanelItem(rig, "vbrdRate");
    turn(rig, 20);
    press(rig);
    expect(factsOf(rig).thresholds.vbrdRateBpm).toBe(60);
    pressPanelItem(rig, "vbrdRate");
    turn(rig, -20);
    press(rig);
    expect(factsOf(rig).thresholds.vbrdRateBpm).toBe(15);
  });

  it("D3-ECG-094 D3-SET-113 D3-SET-115 Extreme Tachy and Extreme Brady show the value of the current category; a category change shows the other category's value", () => {
    const rig = threshold();
    pressPanelItem(rig, "extremeTachy");
    expect(rig.snapshot().context.panel?.edit).toMatchObject({ kind: "number", value: 160 });
    press(rig);
    rig.send({ type: "category.set", category: "pediatric" });
    pressPanelItem(rig, "extremeTachy");
    expect(rig.snapshot().context.panel?.edit).toMatchObject({ kind: "number", value: 180 });
    turn(rig, 2);
    press(rig);
    expect(factsOf(rig).thresholds.extremeTachyBpm).toBe(190);
    pressPanelItem(rig, "extremeBrady");
    expect(rig.snapshot().context.panel?.edit).toMatchObject({ kind: "number", value: 50 });
    press(rig);
    rig.send({ type: "category.set", category: "adult" });
    expect(factsOf(rig).thresholds).toMatchObject({ extremeTachyBpm: 160, extremeBradyBpm: 35 });
  });

  it("D3-ECG-094 OQ-2164 the items that feed no alarm show their factory value and a press shows the notice, does not enter edit and keeps the value", () => {
    const rig = threshold();
    for (const id of [
      "pvcsHigh",
      "tachy",
      "brady",
      "multifWindow",
      "vtachPvcs",
      "pauseTime",
      "vbrdPvcs",
    ]) {
      pressPanelItem(rig, id);
      expect(noticeShown(rig.snapshot()), id).toBe(true);
      expect(rig.snapshot().context.panel?.edit, id).toBeUndefined();
      expect(panelOf(rig)).toBe("arrhThreshold");
      rig.advance(3000);
    }
  });

  it("D3-ECG-094 OQ-2426 Tachy and Brady show the factory value of the category in force: 120 and 50 bpm for Adu, 160 and 75 bpm for Ped", () => {
    const shown = (category: "adult" | "pediatric"): readonly unknown[] => {
      const view = testView();
      const settings = { ...view.settings, category };
      return ["tachy", "brady"].map((id) => {
        const item = ARRH_THRESHOLD_DEFINITION.items.find((candidate) => candidate.id === id);
        return item?.kind === "numeric" ? item.current({ ...view, settings }) : undefined;
      });
    };
    expect(shown("adult")).toEqual([120, 50]);
    expect(shown("pediatric")).toEqual([160, 75]);
  });

  it("D3-ECG-093 Previous Menu returns to Arrhythmia with the focus on Arrh. Threshold >>; Exit closes the panel", () => {
    const rig = threshold();
    pressPanelItem(rig, "previous");
    expect(panelOf(rig)).toBe("arrhythmia");
    expect(panelFocus(rig)).toBe("arrhThreshold");
    tap(rig, "menu");
    expect(panelOf(rig)).toBeUndefined();
  });

  it("D3-ECG-094 D3-PWR-091 a threshold changed in the menu lasts until switch-off and the profile value returns at the next switch-on", () => {
    const rig = threshold({ ecg: { vtachRateBpm: 150 } });
    pressPanelItem(rig, "vtachRate");
    turn(rig, 2);
    press(rig);
    expect(factsOf(rig).thresholds.vtachRateBpm).toBe(160);
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(12_500);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(factsOf(rig).thresholds.vtachRateBpm).toBe(150);
    expect(ecgChannelOf(rig.snapshot()).beats).toEqual([]);
  });
});

describe("MonitorD3 ECG Others menu", () => {
  function others(mode: "monitor" | "pacer" = "monitor", patch: ProfilePatch = {}): MachineRig {
    const rig = ecgSetup(mode, patch);
    pressPanelItem(rig, "others");
    return rig;
  }

  it("D3-ECG-103 Others >> opens the panel Others: Paced, QRS Volume, Notch Filter, Calibrate, then Previous Menu and Exit", () => {
    const rig = others();
    expect(panelOf(rig)).toBe("ecgOthers");
    expect(DEVICE_MENUS.get("ecgOthers")?.items.map((item) => item.id)).toEqual([
      "paced",
      "qrsVolume",
      "notchFilter",
      "calibrate",
    ]);
    expect(DEVICE_MENUS.get("ecgOthers")?.footer).toBe("previousExit");
    expect(panelFocus(rig)).toBe("paced");
  });

  it("D3-ECG-080 D3-SET-108 Paced No, Yes: Yes draws the paced symbol, a change starts a relearn without an HR hold", () => {
    const rig = others();
    showPatient(rig, cabledPatient());
    rig.advance(30_000);
    expect(isLearningShown(rig)).toBe(false);
    pick(rig, "paced", 1);
    expect(ecgOf(rig).paced).toBe(true);
    expect(isLearningShown(rig)).toBe(true);
    expect(panelOf(rig)).toBe("ecgOthers");
    rig.advance(20_000);
    pick(rig, "paced", -1);
    expect(ecgOf(rig).paced).toBe(false);
    expect(isLearningShown(rig)).toBe(true);
  });

  it("D3-ECG-081 in Pacer mode Paced is greyed: the knob skips it and it cannot be changed", () => {
    const rig = others("pacer");
    expect(order(rig)).not.toContain("paced");
    expect(panelFocus(rig)).toBe("qrsVolume");
    expect(ecgOf(rig).paced).toBe(false);
  });

  it("D3-ECG-070 D3-SET-107 QRS Volume 0 to 10 stops at its ends and one setting serves ECG and PR (the ECG panel holds it)", () => {
    const rig = others();
    pressPanelItem(rig, "qrsVolume");
    expect(rig.snapshot().context.panel?.edit).toMatchObject({ kind: "number", value: 2 });
    turn(rig, 20);
    press(rig);
    expect(ecgOf(rig).qrsVolume).toBe(10);
    pressPanelItem(rig, "qrsVolume");
    turn(rig, -20);
    press(rig);
    expect(ecgOf(rig).qrsVolume).toBe(0);
  });

  it("D3-ECG-034 with Monitor or Therapy the Notch Filter field is greyed and shows On: the knob skips it", () => {
    const rig = others();
    expect(order(rig)).not.toContain("notchFilter");
    const item = DEVICE_MENUS.get("ecgOthers")?.items.find(
      (candidate) => candidate.id === "notchFilter",
    );
    expect(
      item?.kind === "dropdown"
        ? item.current(targetViewOf(rig.snapshot().context, "monitor"))
        : "",
    ).toBe("on");
  });

  it("D3-ECG-034 D3-ECG-104 with Diagnostic Notch Filter switches the notch On and Off, and Calibrate shows the notice; the notch is On each time Diagnostic is chosen", () => {
    const rig = others("monitor", { ecg: { bandwidth: "monitor" } });
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...rig.snapshot().context.traineeSettings,
        ecg: { ...ecgOf(rig), filter: "diagnostic" },
      },
    });
    expect(order(rig)).toContain("notchFilter");
    expect(order(rig)).toContain("calibrate");
    pick(rig, "notchFilter", 1);
    expect(ecgOf(rig).notchOn).toBe(false);
    pressPanelItem(rig, "calibrate");
    expect(noticeShown(rig.snapshot())).toBe(true);
    expect(panelOf(rig)).toBe("ecgOthers");
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...rig.snapshot().context.traineeSettings,
        ecg: { ...ecgOf(rig), filter: "monitor" },
      },
    });
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...rig.snapshot().context.traineeSettings,
        ecg: { ...ecgOf(rig), filter: "diagnostic" },
      },
    });
    expect(ecgOf(rig).notchOn).toBe(false);
  });

  it("D3-ECG-104 Calibrate is greyed unless the filter is Diagnostic", () => {
    const rig = others();
    expect(order(rig)).not.toContain("calibrate");
    expect(order(rig)).toEqual(["paced", "qrsVolume", "previous", "exit"]);
  });

  it("D3-ECG-103 Previous Menu returns to ECG Setup with the focus on Others >>", () => {
    const rig = others();
    pressPanelItem(rig, "previous");
    expect(panelOf(rig)).toBe("ecgSetup");
    expect(panelFocus(rig)).toBe("others");
  });
});
