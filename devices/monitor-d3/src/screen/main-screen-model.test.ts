import { afterEach, describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import {
  createRig,
  createRunningRig,
  withBattery,
  withMains,
} from "../machine/machine-rig.test-support.js";
import { quietCo2 } from "../machine/monitoring.test-support.js";
import {
  blocksFor,
  bottomRowFor,
  layoutFor,
  promptTextOf,
  rowsFor,
  screenModeOf,
  topRowFor,
  windowFor,
} from "./main-screen-model.js";
import { translator } from "./screen.test-support.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

function running(
  position: "monitor" | "manual" | "pacer" | "aed",
  setup: MonitorD3SetupProfile = withMains(true),
): MachineRig {
  const rig = createRunningRig(position, { setup });
  quietCo2(rig);
  rigs.push(rig);
  return rig;
}

describe("MonitorD3 main screen model", () => {
  it("D3-SCR-006 the mode of the screen is the mode of the machine, Monitor for a state without a mode", () => {
    expect(screenModeOf(running("aed").snapshot())).toBe("aed");
    const off = createRig();
    rigs.push(off);
    expect(screenModeOf(off.snapshot())).toBe("monitor");
  });

  it("D3-SCR-013 D3-SCR-017 the layout follows the mode and monitor para of the profile in force; panelOpen is the input of D3-SCR-019", () => {
    const manual = running("manual").snapshot();
    expect(layoutFor(manual, false).window?.box.top).toBe(259);
    expect(layoutFor(manual, true).window).toBeUndefined();
    const aux = running("manual", {
      ...withMains(true),
      manual: { ...monitorD3FactoryProfile.manual, monitorPara: "spo2" },
    }).snapshot();
    expect(layoutFor(aux, false).blocks.map((block) => block.id)).toEqual([
      "ecgBlock",
      "spo2Block",
      "prBlock",
    ]);
  });

  it("D3-SCR-014 D3-SCR-041 the rows and blocks of a layout are the views of the settings in force", () => {
    const snapshot = running("monitor").snapshot();
    const layout = layoutFor(snapshot, false);
    expect(rowsFor(snapshot, layout, translator()).map((row) => row.kind)).toEqual([
      "ecg1",
      "pleth",
      "co2",
    ]);
    expect(blocksFor(snapshot, layout, translator(), 0).map((block) => block.label)).toEqual([
      "ECG",
      "SpO2",
      "PR",
      "CO2",
      "NIBP",
    ]);
  });

  it("D3-SCR-021 D3-SCR-023 D3-SCR-028 D3-SCR-029 the top row holds the category, the paced flag, the date and time and the battery symbol; the alarm symbol and the physiological area are empty and the technical area shows the low ECG Lead Off of the unconnected patient", () => {
    const view = topRowFor(
      running("monitor", withBattery(30, withMains(true))).snapshot(),
      12_345_678_000,
      translator(),
    );
    expect(view).toEqual({
      category: "Adu",
      paced: false,
      dateTime: "1970-05-23 21:21:18",
      alarmSymbol: undefined,
      phys: undefined,
      // ECG Lead Off and SpO2 Sensor Off take turns every 2000 ms; at this time the second one shows.
      tech: { text: "SpO2 Sensor Off", look: "box", level: "low" },
      battery: "level2",
    });
  });

  it("D3-SCR-048 the window view carries the mode label Manual or AED; the pacer window and Monitor have none", () => {
    const labelOf = (position: "monitor" | "manual" | "pacer" | "aed"): string | undefined => {
      const snapshot = running(position).snapshot();
      const view = windowFor(layoutFor(snapshot, false), screenModeOf(snapshot), translator());
      return view === undefined ? "none" : view.modeLabel;
    };
    expect([labelOf("monitor"), labelOf("manual"), labelOf("aed"), labelOf("pacer")]).toEqual([
      "none",
      "Manual",
      "AED",
      undefined,
    ]);
  });

  it("D3-MSG-004 D3-SCR-052 the prompt text is that of the notice, of a marked event or of a prompt of 04, and nothing for none", () => {
    const i18n = translator();
    expect(promptTextOf(undefined, i18n)).toBeUndefined();
    expect(promptTextOf({ source: "notice" }, i18n)).toBe("Not Implemented");
    expect(
      promptTextOf({ source: "mark", mark: { text: "Generic 16:08:45", markedAt: 0 } }, i18n),
    ).toBe("Generic 16:08:45");
    expect(
      promptTextOf({ source: "prompt", prompt: { key: "learningEcg", startedAt: 0 } }, i18n),
    ).toBe("Learning ECG");
  });

  it("D3-SCR-051 D3-SCR-052 the bottom row has the runtime of the mission, no prompt and the Monitor labels (D3-ALM-160: `Alarm Reset` in `soft3`)", () => {
    const view = bottomRowFor(running("monitor").snapshot(), 7123, translator());
    expect(view.runtime).toBe("00:07");
    expect(view.prompt).toBeUndefined();
    expect(
      view.softLabels.map((label) => (label.kind === "text" ? label.text : label.kind)),
    ).toEqual(["Freeze", "Trends", "Alarm Reset"]);
  });
});
