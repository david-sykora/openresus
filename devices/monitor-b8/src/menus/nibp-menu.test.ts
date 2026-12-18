import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { TranslationKey } from "@openresus/i18n";
import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { catalogueText } from "../catalogue.test-support.js";
import { playedTones } from "../machine/machine-rig.test-support.js";
import {
  examplePatient,
  nibpNow,
  startNibpRig,
  stopNibpRigs,
} from "../machine/nibp-rig.test-support.js";
import { panelViewOf } from "../machine/selectors.js";
import { windowsOf } from "../screen/windows.js";
import {
  choiceTexts,
  controlOf,
  noticeShown,
  openMenuOf,
  pageControls,
  pick,
  stopMenuRigs,
  valueOf,
} from "./menu-rig.test-support.js";
import { NO_ALARM_SCENE } from "./menu-values.js";
import { NIBP_MENU } from "./nibp-menu.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { ControlDefinition } from "./menu-definition.js";

afterEach(() => {
  stopMenuRigs();
  stopNibpRigs();
});

/** The NIBP menu of a device with a cuff, open on its Setup tab. */
function nibpMenu(): MachineRig {
  return openMenuOf("nibp", examplePatient());
}

function textOf(key: Parameters<typeof catalogueText>[1]): string {
  return catalogueText("en", key) ?? key;
}

function activeIds(rig: MachineRig): readonly string[] {
  return [...(panelViewOf(rig.snapshot().context)?.values.active ?? [])].toSorted();
}

/** The text of a control's label as one line: the device line breaks of B8-NBP-070 are spaces here. */
function labelOf(rig: MachineRig, id: string): string {
  const control = controlOf(rig, id);
  if (control.kind === "button") {
    return control.labelKey === undefined ? "" : textOf(control.labelKey).replaceAll("\n", " ");
  }
  return control.kind === "selection" ? textOf(control.labelKey).replaceAll("\n", " ") : "";
}

/** Every catalogue key a control shows: its label, its field label and the keys of its choices. */
function keysOf(control: ControlDefinition): readonly TranslationKey[] {
  const label = "labelKey" in control && control.labelKey !== undefined ? [control.labelKey] : [];
  const heading = "heading" in control && control.heading !== undefined ? [control.heading] : [];
  const choices =
    "choices" in control
      ? control.choices.flatMap((choice) => (choice.kind === "key" ? [choice.key] : []))
      : [];
  return [...label, ...heading, ...choices];
}

function settingsOf(rig: MachineRig): MonitorB8SetupProfile["nibp"] {
  return rig.snapshot().context.settings.nibp;
}

describe("MonitorB8 NIBP menu: layout and focus", () => {
  it("B8-NBP-070 a touch on the NIBP window opens Non-Invasive Blood Pressure on the tab Setup with the focus on the NIBP Auto button", () => {
    const rig = nibpMenu();
    expect(rig.snapshot().context.panel).toMatchObject({ menu: "nibp", tab: "setup" });
    expect(textOf(NIBP_MENU.titleKey)).toBe("Non-Invasive Blood Pressure");
    expect(rig.snapshot().context.focus).toBe("panel.control.nibpAuto");
  });

  it("B8-NBP-070 the Setup tab has, in the left column x 143, the NIBP Auto key (rows 0 and 1) with its field label and the stopwatch, Cycle Time (2), Completed NIBP Volume (4) and Display Format (5), and in the right column x 443 Start Manual NIBP (0) with the cuff, Start STAT (1), Cuff Size (4) with the asterisk, Auto Initial Inflate (5) and Init. Pressure (6); rows 3 (left) and 2 and 3 (right) stay empty", () => {
    const rig = nibpMenu();
    expect(
      pageControls(rig).map((control) => [control.id, control.kind, control.x, control.row]),
    ).toEqual([
      ["nibpAuto", "selection", 143, 0],
      ["cycleTime", "list", 143, 2],
      ["completedVolume", "volume", 143, 4],
      ["displayFormat", "list", 143, 5],
      ["nibpManual", "button", 443, 0],
      ["nibpStat", "button", 443, 1],
      ["cuffSize", "list", 443, 4],
      ["autoInitialInflate", "checkbox", 443, 5],
      ["initPressure", "spinner", 443, 6],
    ]);
    const rows = pageControls(rig).map((control) => control.row);
    expect(rows).not.toContain(3);
    expect(pageControls(rig).filter((control) => control.x === 443 && control.row === 2)).toEqual(
      [],
    );
    const auto = controlOf(rig, "nibpAuto");
    expect(
      auto.kind === "selection" && [auto.icon, textOf(auto.heading ?? "device.monitorB8.name")],
    ).toEqual(["stopwatch", "NIBP\nAuto"]);
    const manual = controlOf(rig, "nibpManual");
    expect(manual.kind === "button" && [manual.icon, manual.chevron]).toEqual(["cuff", false]);
    const cuff = controlOf(rig, "cuffSize");
    expect(cuff.kind === "list" && cuff.symbol).toBe("asterisk");
  });

  it("B8-NBP-070 B8-NBP-077 B8-ALM-183 the tabs are Setup and Alarms, both selectable, and there is no Start Venous Stasis", () => {
    expect(NIBP_MENU.tabs.map((tab) => [textOf(tab.labelKey), tab.enabled])).toEqual([
      ["Setup", true],
      ["Alarms", true],
    ]);
    const rig = nibpMenu();
    rig.send({ type: "panel.tab", level: "tab", id: "alarms" });
    expect(rig.snapshot().context.panel).toMatchObject({ tab: "alarms" });
    expect(noticeShown(rig)).toBe(false);
    rig.send({ type: "panel.tab", level: "tab", id: "setup" });
    const labels = pageControls(rig).flatMap((control) =>
      control.kind === "button" ? [labelOf(rig, control.id)] : [],
    );
    expect(labels.join(" ")).not.toMatch(/Venous/u);
  });

  it("B8-NBP-070 B8-NBP-012 every label, field label and choice of the menu has a text in every language, in every state of the buttons", () => {
    const scenes = [
      { measuring: false, cycling: false, stat: false },
      { measuring: true, cycling: true, stat: true },
    ];
    for (const nibp of scenes) {
      const menu = NIBP_MENU.adapt?.({
        leadSet: "limb5",
        settings: monitorB8FactoryProfile,
        nibp,
        ...NO_ALARM_SCENE,
      });
      for (const control of menu?.tabs[0]?.controls ?? []) {
        for (const key of keysOf(control)) {
          for (const locale of ["en", "cs", "uk"]) {
            expect(catalogueText(locale, key) ?? "", `${locale} ${key}`).not.toBe("");
          }
        }
      }
    }
  });
});

describe("MonitorB8 NIBP menu: the buttons by state", () => {
  it("B8-NBP-012 Start Manual NIBP reads Cancel NIBP on buttonActive while a measurement runs", () => {
    const rig = nibpMenu();
    expect(labelOf(rig, "nibpManual")).toBe("Start Manual NIBP");
    expect(activeIds(rig)).toEqual([]);
    rig.send({ type: "panel.activate", control: "nibpManual" });
    expect(rig.snapshot().context.nibp.phase).toBe("starting");
    expect(labelOf(rig, "nibpManual")).toBe("Cancel NIBP");
    expect(activeIds(rig)).toEqual(["nibpManual"]);
    rig.send({ type: "panel.activate", control: "nibpManual" });
    expect(labelOf(rig, "nibpManual")).toBe("Start Manual NIBP");
    expect(activeIds(rig)).toEqual([]);
  });

  it("B8-NBP-012 B8-NBP-011 the NIBP Auto key reads Start Cycling, and Stop Cycling above ON on buttonActive while NIBP Auto is on", () => {
    const rig = nibpMenu();
    expect(labelOf(rig, "nibpAuto")).toBe("Start Cycling");
    expect(valueOf(rig, "nibpAuto")).toBe(0);
    const auto = controlOf(rig, "nibpAuto");
    expect(
      auto.kind === "selection" &&
        auto.choices.map((choice) => (choice.kind === "key" ? textOf(choice.key) : choice.text)),
    ).toEqual(["", "ON"]);
    rig.send({ type: "panel.activate", control: "nibpAuto" });
    expect(rig.snapshot().context.nibp.auto).toBeDefined();
    expect(rig.snapshot().context.nibp.mode).toBe("auto");
    expect(labelOf(rig, "nibpAuto")).toBe("Stop Cycling");
    expect(valueOf(rig, "nibpAuto")).toBe(1);
    expect(activeIds(rig)).toEqual(["nibpAuto", "nibpManual"]);
    rig.send({ type: "panel.activate", control: "nibpAuto" });
    expect(rig.snapshot().context.nibp.auto).toBeUndefined();
    expect(labelOf(rig, "nibpAuto")).toBe("Start Cycling");
  });

  it("B8-NBP-012 B8-NBP-053 Start STAT reads Stop STAT on buttonActive while STAT runs and starts no second period", () => {
    const rig = nibpMenu();
    expect(labelOf(rig, "nibpStat")).toBe("Start STAT");
    rig.send({ type: "panel.activate", control: "nibpStat" });
    expect(rig.snapshot().context.nibp.mode).toBe("stat");
    expect(labelOf(rig, "nibpStat")).toBe("Stop STAT");
    expect(activeIds(rig)).toEqual(["nibpManual", "nibpStat"]);
    rig.send({ type: "panel.activate", control: "nibpStat" });
    expect(rig.snapshot().context.nibp.stat).toBeUndefined();
    expect(labelOf(rig, "nibpStat")).toBe("Start STAT");
  });
});

describe("MonitorB8 NIBP menu: Cycle Time", () => {
  it("B8-NBP-071 B8-NBP-040 Cycle Time is a list of the thirteen cycle times with the current value highlighted", () => {
    const rig = nibpMenu();
    expect(choiceTexts(rig, "cycleTime")).toEqual([
      "1 min",
      "2 min",
      "2.5 min",
      "3 min",
      "4 min",
      "5 min",
      "10 min",
      "15 min",
      "20 min",
      "30 min",
      "1 h",
      "2 h",
      "4 h",
    ]);
    expect(valueOf(rig, "cycleTime")).toBe(7);
    rig.send({ type: "panel.activate", control: "cycleTime" });
    expect(rig.snapshot().context.panel).toMatchObject({ mode: "list", control: "cycleTime" });
  });

  it("B8-NBP-071 B8-NBP-043 a choice applies at once, also to a running cycle: the next start is on the new grid from the time of the change", () => {
    const rig = openMenuOf("nibp", examplePatient());
    // One hour and two minutes is enough to start away from the first grid point: the grid repeats
    // every cycle, so four hours (the cost grows with the simulated time) prove nothing more.
    const startMs = 3_600_000 + 2 * 60_000;
    const hourMs = 3_600_000;
    rig.advance(startMs);
    rig.send({ type: "panel.activate", control: "nibpAuto" });
    expect(rig.snapshot().context.nibp.auto?.dueAt).toBe(hourMs + 15 * 60_000);
    pick(rig, "cycleTime", 5);
    expect(settingsOf(rig).cycleTimeMin).toBe(5);
    expect(valueOf(rig, "cycleTime")).toBe(5);
    expect(rig.snapshot().context.nibp.auto?.dueAt).toBe(hourMs + 5 * 60_000);
  });
});

describe("MonitorB8 NIBP menu: Completed NIBP Volume", () => {
  it("B8-NBP-072 Completed NIBP Volume steps by 1 between 0 and 10 and stops at both ends", () => {
    const rig = nibpMenu();
    expect(controlOf(rig, "completedVolume").kind).toBe("volume");
    expect(choiceTexts(rig, "completedVolume")).toEqual([
      "0",
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
    ]);
    expect(valueOf(rig, "completedVolume")).toBe(3);
    for (let step = 0; step < 4; step += 1) {
      rig.send({ type: "panel.step", control: "completedVolume", delta: -1 });
    }
    expect(settingsOf(rig).completedVolume).toBe(0);
    for (let step = 0; step < 12; step += 1) {
      rig.send({ type: "panel.step", control: "completedVolume", delta: 1 });
    }
    expect(settingsOf(rig).completedVolume).toBe(10);
  });

  it("B8-NBP-072 B8-SND-014 B8-SND-019 each change plays tone-nibp-done once at the new volume / 10, 0 is silent, and the next result plays it at the new volume", () => {
    const rig = nibpMenu();
    rig.send({ type: "panel.step", control: "completedVolume", delta: 1 });
    expect(playedTones(rig.take()).filter((tone) => tone.startsWith("tone-nibp-done"))).toEqual([
      "tone-nibp-done 0.4",
    ]);
    rig.send({ type: "panel.valueSet", control: "completedVolume", value: 0 });
    expect(playedTones(rig.take()).filter((tone) => tone.startsWith("tone-nibp-done"))).toEqual([]);
    rig.send({ type: "panel.valueSet", control: "completedVolume", value: 7 });
    rig.take();
    rig.send({ type: "panel.activate", control: "nibpManual" });
    rig.take();
    rig.advance(20_400);
    expect(playedTones(rig.take())).toEqual(["tone-nibp-done 0.7"]);
  });
});

describe("MonitorB8 NIBP menu: Display Format, Cuff Size, Auto Initial Inflate and Init. Pressure", () => {
  it("B8-NBP-073 B8-NBP-003 Display Format lists Sys/Dia (Mean) and (Mean) Sys/Dia and a choice changes the window at once", () => {
    const rig = nibpMenu();
    expect(choiceTexts(rig, "displayFormat")).toEqual(["Sys/Dia (Mean)", "(Mean) Sys/Dia"]);
    pick(rig, "displayFormat", 1);
    const { settings } = rig.snapshot().context;
    expect(settings.nibp.displayFormat).toBe("meanSysDia");
    const view = windowsOf(
      settings,
      createTranslator({ locale: "en", catalogues }),
      undefined,
      nibpNow(rig),
    ).find((window) => window.id === "nibp");
    expect(view?.body).toMatchObject({
      kind: "nibp",
      primary: { text: "(---)", labels: ["M"] },
    });
  });

  it("B8-NBP-074 B8-SET-123 B8-OPT-061 Cuff Size lists Adult, Child and Infant; Child and Infant show the notice and Adult stays", () => {
    const rig = nibpMenu();
    expect(choiceTexts(rig, "cuffSize")).toEqual(["Adult", "Child", "Infant"]);
    for (const row of [1, 2]) {
      pick(rig, "cuffSize", row);
      expect(noticeShown(rig)).toBe(true);
      expect(settingsOf(rig).cuffSize).toBe("adult");
      expect(valueOf(rig, "cuffSize")).toBe(0);
      rig.advance(3000);
    }
    pick(rig, "cuffSize", 0);
    expect(noticeShown(rig)).toBe(false);
  });

  it("B8-NBP-075 B8-SET-124 Auto Initial Inflate is checked at the factory: Init. Pressure is greyed and shows 135; unchecking enables the spinner with that value (OQ-1447)", () => {
    const rig = nibpMenu();
    expect(valueOf(rig, "autoInitialInflate")).toBe(1);
    expect(controlOf(rig, "initPressure").enabled).toBe(false);
    expect(valueOf(rig, "initPressure")).toBe(7);
    rig.send({ type: "panel.activate", control: "autoInitialInflate" });
    expect(settingsOf(rig).autoInitialInflate).toBe(false);
    expect(controlOf(rig, "initPressure").enabled).toBe(true);
    expect(choiceTexts(rig, "initPressure")[valueOf(rig, "initPressure") ?? 0]).toBe("135");
    rig.send({ type: "panel.activate", control: "autoInitialInflate" });
    expect(settingsOf(rig).autoInitialInflate).toBe(true);
    expect(controlOf(rig, "initPressure").enabled).toBe(false);
  });

  it("B8-NBP-076 B8-SET-125 Init. Pressure is a spinner of 100 to 250 mmHg in steps of 5 that stops at both ends", () => {
    const rig = nibpMenu();
    rig.send({ type: "panel.activate", control: "autoInitialInflate" });
    const texts = choiceTexts(rig, "initPressure");
    expect(texts).toHaveLength(31);
    expect([texts.at(0), texts.at(1), texts.at(-1)]).toEqual(["100", "105", "250"]);
    for (let step = 0; step < 10; step += 1) {
      rig.send({ type: "panel.step", control: "initPressure", delta: -1 });
    }
    expect(settingsOf(rig).initPressureMmHg).toBe(100);
    for (let step = 0; step < 40; step += 1) {
      rig.send({ type: "panel.step", control: "initPressure", delta: 1 });
    }
    expect(settingsOf(rig).initPressureMmHg).toBe(250);
  });

  it("B8-NBP-022 B8-NBP-076 a change of Init. Pressure or of Auto Initial Inflate makes the next measurement inflate to the initial pressure again, not to the previous systolic + 30", () => {
    const rig = nibpMenu();
    rig.send({ type: "panel.activate", control: "nibpManual" });
    rig.advance(21_700);
    expect(rig.snapshot().context.nibp.previousSystolic).toBe(126);
    rig.send({ type: "panel.activate", control: "autoInitialInflate" });
    expect(rig.snapshot().context.nibp.previousSystolic).toBeUndefined();
    rig.send({ type: "panel.step", control: "initPressure", delta: 1 });
    expect(settingsOf(rig).initPressureMmHg).toBe(140);
    rig.send({ type: "panel.activate", control: "nibpManual" });
    rig.advance(1000 + 5600);
    expect(rig.snapshot().context.nibp.run?.targetMmHg).toBe(140);
  });

  it.each([
    ["B8-SET-120", { cycleTimeMin: 2.5 } as const, "cycleTime", 2],
    ["B8-SET-120", { cycleTimeMin: 240 } as const, "cycleTime", 12],
    ["B8-SET-121", { completedVolume: 0 } as const, "completedVolume", 0],
    ["B8-SET-121", { completedVolume: 10 } as const, "completedVolume", 10],
    ["B8-SET-122", { displayFormat: "meanSysDia" } as const, "displayFormat", 1],
    ["B8-SET-123", { cuffSize: "adult" } as const, "cuffSize", 0],
    ["B8-SET-124", { autoInitialInflate: false } as const, "autoInitialInflate", 0],
    [
      "B8-SET-125",
      { autoInitialInflate: false, initPressureMmHg: 100 } as const,
      "initPressure",
      0,
    ],
    [
      "B8-SET-125",
      { autoInitialInflate: false, initPressureMmHg: 250 } as const,
      "initPressure",
      30,
    ],
  ])(
    "%s a non-factory value of the profile is the start value of its setting in the menu: %j shows %s at %s",
    (_id, change, control, value) => {
      const rig = startNibpRig({ nibp: change });
      rig.send({ type: "window.open", window: "nibp" });
      expect(valueOf(rig, control)).toBe(value);
    },
  );
});
