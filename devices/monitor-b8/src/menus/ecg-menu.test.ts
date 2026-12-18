import { afterEach, describe, expect, it } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { EcgLeadSet } from "@openresus/protocol";

import { catalogueText } from "../catalogue.test-support.js";
import { playedTones } from "../machine/machine-rig.test-support.js";
import { monitoredPatient } from "../monitoring/patient.test-support.js";
import { FRESH_NIBP } from "../nibp/nibp-model.js";
import { nibpSignalsOf } from "../nibp/nibp-signals.js";
import { FOOTER_LINE, PANEL_BOX, controlBox, listBox } from "../screen/panel-layout.js";
import { ECG_SIZES, ecgMenuFor, leadChoicesOf } from "./ecg-menu.js";
import {
  controlOf,
  choiceTexts,
  noticeShown,
  openMenuOf,
  pageControls,
  pick,
  stopMenuRigs,
  valueOf,
} from "./menu-rig.test-support.js";
import { NO_ALARM_SCENE } from "./menu-values.js";

import type { MenuScene } from "./menu-definition.js";

afterEach(stopMenuRigs);

function scene(leadSet: EcgLeadSet): MenuScene {
  return {
    leadSet,
    settings: monitorB8FactoryProfile,
    nibp: nibpSignalsOf(FRESH_NIBP),
    ...NO_ALARM_SCENE,
  };
}

describe("MonitorB8 ECG menu: layout and focus", () => {
  it("B8-ECG-050 a touch on the HR window opens the menu ECG at the submenu tab ECG and the tab Setup", () => {
    const rig = openMenuOf("hr");
    expect(rig.snapshot().context.panel).toMatchObject({
      menu: "ecg",
      submenu: "ecg",
      tab: "setup",
    });
    const menu = ecgMenuFor(scene("limb5"));
    expect(catalogueText("en", menu.titleKey)).toBe("ECG");
    expect(menu.submenus.map((submenu) => catalogueText("en", submenu.labelKey))).toEqual([
      "ECG",
      "ST",
      "QT",
      "Arrhythmia",
    ]);
    expect(menu.submenus[0]?.tabs.map((tab) => catalogueText("en", tab.labelKey))).toEqual([
      "Setup",
      "Advanced",
      "HR/PR Alarms",
      "PVC/SVC Alarms",
    ]);
  });

  it("B8-ECG-051 OQ-1435 Setup has the three lead lists, Va Lead Position, Update Lead Set and ECG Source on the left and Beat Volume, Beat Source, Size, Hemo Sweep Speed, 12 Lead Analysis and All ECG Waveforms on the right, with the focus on ECG 1 Lead", () => {
    const rig = openMenuOf("hr");
    const columns = (x: number): readonly string[] =>
      pageControls(rig)
        .filter((control) => control.x === x)
        .toSorted((left, right) => left.row - right.row)
        .map((control) => control.id);
    expect(columns(143)).toEqual([
      "ecg1Lead",
      "ecg2Lead",
      "ecg3Lead",
      "vaLeadPosition",
      "updateLeadSet",
      "ecgSource",
    ]);
    expect(columns(443)).toEqual([
      "beatVolume",
      "beatSource",
      "size",
      "hemoSweepSpeed",
      "twelveLeadAnalysis",
      "allEcgWaveforms",
    ]);
    const rowsOf = (x: number): readonly number[] =>
      pageControls(rig)
        .filter((control) => control.x === x)
        .toSorted((left, right) => left.row - right.row)
        .map((control) => control.row);
    expect(rowsOf(143)).toEqual([0, 1, 2, 3, 5, 6]);
    expect(rowsOf(443)).toEqual([0, 1, 3, 4, 5, 6]);
    expect(rig.snapshot().context.focus).toBe("panel.control.ecg1Lead");
    expect(pageControls(rig).map((control) => control.kind)).toEqual([
      "list",
      "list",
      "list",
      "list",
      "button",
      "button",
      "volume",
      "list",
      "list",
      "list",
      "button",
      "button",
    ]);
    expect(
      pageControls(rig)
        .filter((control) => control.kind === "button" && control.chevron)
        .map((control) => control.id),
    ).toEqual(["ecgSource", "twelveLeadAnalysis", "allEcgWaveforms"]);
    expect(controlOf(rig, "beatSource")).toMatchObject({ symbol: "heart" });
  });

  it("B8-ECG-051 OQ-1375 the rows stand on the tops of the second row of tabs (y 303 + 77.5 r): rows 4 (left) and 2 (right) are empty, the last row ends at y 826 above the footer line, and the open list Hemo Sweep Speed ends at y 903, inside the panel", () => {
    const rig = openMenuOf("hr");
    const top = (id: string): number => controlBox(controlOf(rig, id), 2).top;
    expect(
      ["ecg1Lead", "ecg2Lead", "ecg3Lead", "vaLeadPosition", "updateLeadSet", "ecgSource"].map(top),
    ).toEqual([303, 381, 458, 536, 691, 768]);
    expect(
      [
        "beatVolume",
        "beatSource",
        "size",
        "hemoSweepSpeed",
        "twelveLeadAnalysis",
        "allEcgWaveforms",
      ].map(top),
    ).toEqual([303, 381, 536, 613, 691, 768]);
    for (const control of pageControls(rig)) {
      const box = controlBox(control, 2);
      expect(box.top + box.height, control.id).toBeLessThanOrEqual(FOOTER_LINE.top - 1);
    }
    expect(Math.max(...pageControls(rig).map((control) => controlBox(control, 2).top + 58))).toBe(
      826,
    );
    const hemo = controlBox(controlOf(rig, "hemoSweepSpeed"), 2);
    const list = listBox(hemo, 4);
    expect([list.left, list.top, list.top + list.height]).toEqual([443, 671, 903]);
    expect(list.top + list.height).toBeLessThanOrEqual(PANEL_BOX.top + PANEL_BOX.height);
  });

  it.each<readonly [EcgLeadSet, readonly string[], readonly [boolean, boolean, boolean]]>([
    ["none", ["II"], [false, false, false]],
    ["limb3", ["I", "II", "III"], [true, false, false]],
    ["limb5", ["I", "II", "III", "aVR", "aVL", "aVF", "V1"], [true, true, true]],
    [
      "twelveLead",
      ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"],
      [true, true, true],
    ],
  ])(
    "B8-ECG-003 on %s ECG 1 Lead lists %j and the three lists are enabled as %j",
    (set, leads, enabled) => {
      const rig = openMenuOf(
        "hr",
        monitoredPatient({ attachments: { ecgLeads: { set, off: [] } } }),
      );
      expect(choiceTexts(rig, "ecg1Lead")).toEqual(leads);
      expect(["ecg1Lead", "ecg2Lead", "ecg3Lead"].map((id) => controlOf(rig, id).enabled)).toEqual(
        enabled,
      );
    },
  );

  it("B8-ECG-003 OQ-1446 a setting that the lead set does not offer keeps its value and is shown at the end of the list; a greyed list shows its value only", () => {
    const limb3: MenuScene = {
      ...scene("limb3"),
      settings: {
        ...monitorB8FactoryProfile,
        ecg: { ...monitorB8FactoryProfile.ecg, ecg1Lead: "aVL" },
      },
    };
    expect(leadChoicesOf("ecg1Lead", limb3)).toEqual(["I", "II", "III", "aVL"]);
    expect(leadChoicesOf("ecg2Lead", limb3)).toEqual(["V1"]);
    expect(leadChoicesOf("ecg3Lead", scene("none"))).toEqual(["aVL"]);
  });

  it("B8-ECG-004 the lead lists show the factory leads II, V1 and aVL", () => {
    const rig = openMenuOf("hr");
    const shown = ["ecg1Lead", "ecg2Lead", "ecg3Lead"].map((id) =>
      choiceTexts(rig, id).at(valueOf(rig, id) ?? 0),
    );
    expect(shown).toEqual(["II", "V1", "aVL"]);
  });
});

describe("MonitorB8 ECG menu: choices", () => {
  it("B8-ECG-052 a lead chosen from the list applies at once and the menu stays open", () => {
    const rig = openMenuOf("hr");
    pick(rig, "ecg1Lead", 3);
    expect(rig.snapshot().context.settings.ecg.ecg1Lead).toBe("aVR");
    expect(rig.snapshot().context.panel).toMatchObject({ menu: "ecg", mode: "panel" });
    pick(rig, "ecg3Lead", 6);
    expect(rig.snapshot().context.settings.ecg.ecg3Lead).toBe("V1");
  });

  it("B8-ECG-052 Beat Source lists Primary HR, ECG and Pleth, Size the four sizes and Hemo Sweep Speed the four speeds", () => {
    const rig = openMenuOf("hr");
    expect(choiceTexts(rig, "beatSource")).toEqual(["Primary HR", "ECG", "Pleth"]);
    expect(choiceTexts(rig, "size")).toEqual(["0.5x", "1x", "2x", "4x"]);
    expect(choiceTexts(rig, "hemoSweepSpeed")).toEqual([
      "6.25 mm/s",
      "12.5 mm/s",
      "25 mm/s",
      "50 mm/s",
    ]);
    expect(ECG_SIZES).toEqual(["0.5x", "1x", "2x", "4x"]);
    pick(rig, "beatSource", 2);
    pick(rig, "size", 3);
    pick(rig, "hemoSweepSpeed", 0);
    expect(rig.snapshot().context.settings.ecg).toMatchObject({
      beatSource: "pleth",
      size: "4x",
      hemoSweepSpeedMmPerS: 6.25,
    });
  });

  it("B8-ECG-053 B8-SND-014 the decrease speaker lowers Beat Volume by 1, the increase speaker raises it, it stops at 0 and 10 and plays tone-beat once at each new value", () => {
    const rig = openMenuOf("hr");
    const step = (delta: -1 | 1): void => {
      rig.send({ type: "panel.step", control: "beatVolume", delta });
    };
    step(1);
    expect(rig.snapshot().context.settings.ecg.beatVolume).toBe(1);
    expect(playedTones(rig.take())).toEqual(["tone-beat 0.1"]);
    step(-1);
    expect(rig.snapshot().context.settings.ecg.beatVolume).toBe(0);
    expect(playedTones(rig.take())).toEqual([]);
    step(-1);
    expect(rig.snapshot().context.settings.ecg.beatVolume).toBe(0);
    for (let count = 0; count < 12; count += 1) {
      step(1);
    }
    expect(rig.snapshot().context.settings.ecg.beatVolume).toBe(10);
    expect(valueOf(rig, "beatVolume")).toBe(10);
  });

  it("B8-ECG-053 the volume is also set in the edit state with the knob", () => {
    const rig = openMenuOf("hr");
    rig.send({ type: "panel.activate", control: "beatVolume" });
    rig.send({ type: "knob.rotate", delta: 1 });
    rig.send({ type: "knob.rotate", delta: 1 });
    expect(rig.snapshot().context.settings.ecg.beatVolume).toBe(2);
  });
});

describe("MonitorB8 ECG menu: notices, greyed controls and the 12-lead view", () => {
  it.each(["vaLeadPosition", "ecgSource", "allEcgWaveforms"])(
    "B8-ECG-054 B8-OPT-064 %s shows the Not Implemented notice and leaves the menu as it is",
    (id) => {
      const rig = openMenuOf("hr");
      const before = rig.snapshot().context;
      rig.send({ type: "panel.activate", control: id });
      expect(noticeShown(rig)).toBe(true);
      expect(rig.snapshot().context.panel).toEqual(before.panel);
      expect(rig.snapshot().context.settings).toBe(before.settings);
    },
  );

  it("B8-ECG-054 OQ-1436 Va Lead Position shows V1 and Update Lead Set is greyed without effect", () => {
    const rig = openMenuOf("hr");
    expect(choiceTexts(rig, "vaLeadPosition")).toEqual(["V1"]);
    expect(controlOf(rig, "updateLeadSet").enabled).toBe(false);
    rig.send({ type: "panel.activate", control: "updateLeadSet" });
    expect(noticeShown(rig)).toBe(false);
  });

  it("B8-ECG-055 B8-OPT-052 12 Lead Analysis raises the same event as the Procedures key 12 Lead, Analysis, which opens the 12-lead view from the ECG menu", () => {
    const rig = openMenuOf("hr");
    expect(controlOf(rig, "twelveLeadAnalysis")).toMatchObject({
      outcome: { kind: "event", event: { type: "twelveLead.open" } },
    });
    rig.send({ type: "panel.activate", control: "twelveLeadAnalysis" });
    expect(rig.events.filter((event) => event.type === "twelveLead.open")).toHaveLength(1);
    expect(noticeShown(rig)).toBe(false);
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(rig.snapshot().context.twelveLead.view).toMatchObject({
      phase: "realTime",
      openedFrom: "ecgMenu",
    });
  });

  it.each(["advanced", "pvcSvcAlarms"])(
    "B8-ECG-056 the tab %s shows the notice and the menu stays on its tab",
    (id) => {
      const rig = openMenuOf("hr");
      rig.send({ type: "panel.tab", level: "tab", id });
      expect(noticeShown(rig)).toBe(true);
      expect(rig.snapshot().context.panel).toMatchObject({ tab: "setup" });
    },
  );

  it.each(["st", "qt", "arrhythmia"])(
    "B8-ECG-056 the submenu tab %s shows the notice and the menu stays on its tab",
    (id) => {
      const rig = openMenuOf("hr");
      rig.send({ type: "panel.tab", level: "submenu", id });
      expect(noticeShown(rig)).toBe(true);
      expect(rig.snapshot().context.panel).toMatchObject({ submenu: "ecg", tab: "setup" });
    },
  );

  it("B8-ECG-056 B8-ALM-180 the tab HR/PR Alarms is selectable and shows its page without a notice; PVC/SVC Alarms shows the notice", () => {
    const rig = openMenuOf("hr");
    rig.send({ type: "panel.tab", level: "tab", id: "hrPrAlarms" });
    expect(noticeShown(rig)).toBe(false);
    expect(rig.snapshot().context.panel).toMatchObject({ tab: "hrPrAlarms" });
    rig.send({ type: "panel.tab", level: "tab", id: "pvcSvcAlarms" });
    expect(noticeShown(rig)).toBe(true);
    expect(rig.snapshot().context.panel).toMatchObject({ tab: "hrPrAlarms" });
  });

  it("B8-ECG-016 B8-ECG-044 the menu has no waveform filter and no Deactivate ECG Leads Off", () => {
    const rig = openMenuOf("hr");
    const texts = pageControls(rig).map((control) =>
      "labelKey" in control && control.labelKey !== undefined
        ? catalogueText("en", control.labelKey)
        : "",
    );
    expect(texts.join("|")).not.toMatch(/filter|Deactivate/iu);
  });

  it("B8-ECG-030 B8-ECG-031 Beat Volume and Beat Source are single settings of the device", () => {
    const rig = openMenuOf("hr");
    pick(rig, "beatSource", 1);
    rig.send({ type: "panel.exit" });
    rig.send({ type: "window.open", window: "spo2" });
    expect(valueOf(rig, "beatSource")).toBe(1);
  });
});
