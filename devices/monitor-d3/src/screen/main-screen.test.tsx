import { cleanup, render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { brightnessOf, paletteOf, rowOriginOf } from "../machine/index.js";
import { createRunningRig, withBattery, withMains } from "../machine/machine-rig.test-support.js";
import { quietCo2 } from "../machine/monitoring.test-support.js";
import { ManualScheduler, installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { Screen } from "./Screen.js";
import {
  FULL,
  HIGH,
  allByTestId,
  allHtmlByTestId,
  boxOfRect,
  byTestId,
  htmlByTestId,
  translator,
} from "./screen.test-support.js";

import type { MachineSnapshot, MonitorD3Event } from "../machine/index.js";
import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { Box } from "./layout.js";

beforeEach(installCanvasStub);
afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** What a test changes in the factory profile. */
interface ProfileChanges {
  readonly general?: Partial<MonitorD3SetupProfile["general"]>;
  readonly display?: Partial<MonitorD3SetupProfile["display"]>;
  readonly manual?: Partial<MonitorD3SetupProfile["manual"]>;
  readonly ecg?: Partial<MonitorD3SetupProfile["ecg"]>;
}

/** The factory profile with changes. */
function profile(changes: ProfileChanges): MonitorD3SetupProfile {
  const base = withMains(true);
  return {
    ...base,
    general: { ...base.general, ...changes.general },
    display: { ...base.display, ...changes.display },
    manual: { ...base.manual, ...changes.manual },
    ecg: { ...base.ecg, ...changes.ecg },
  };
}

/** A rendered main screen that follows a rig: `send` and `tick` move the machine and the clock reading. */
interface Rendered {
  readonly root: HTMLElement;
  readonly rig: MachineRig;
  readonly send: (event: MonitorD3Event) => void;
  readonly advance: (ms: number) => void;
}

function renderMain(
  position: "monitor" | "manual" | "pacer" | "aed",
  setup: MonitorD3SetupProfile = withMains(true),
  panelOpen = false,
): Rendered {
  const rig = createRunningRig(position, { setup });
  quietCo2(rig);
  const [snapshot, setSnapshot] = createSignal<MachineSnapshot>(rig.snapshot());
  const [tick, setTick] = createSignal(rig.clock.now());
  const refresh = (): void => {
    setSnapshot(rig.snapshot());
    setTick(rig.clock.now());
  };
  const container = render(() => (
    <Screen
      view="main"
      powerState="on"
      powered
      palette={paletteOf(snapshot())}
      brightness={brightnessOf(snapshot())}
      countdown={10}
      i18n={translator()}
      main={{ snapshot, tick, clock: rig.clock, scheduler: new ManualScheduler(), panelOpen }}
    />
  )).container;
  const root = htmlByTestId(container, "monitor-d3-screen");
  return {
    root,
    rig,
    send: (event): void => {
      rig.send(event);
      refresh();
    },
    advance: (ms): void => {
      rig.advance(ms);
      refresh();
    },
  };
}

/** The separators of the screen as text, sorted. */
function separators(root: HTMLElement): readonly string[] {
  return allByTestId(root, "separator")
    .map(boxOfRect)
    .map(
      (box: Box) =>
        `${String(box.left)}..${String(box.right)} x ${String(box.top)}..${String(box.bottom)}`,
    )
    .sort();
}

describe("MonitorD3 main screen per mode", () => {
  it("D3-SCR-006 D3-SCR-013 D3-SCR-014 Monitor mode: the top row, three waveform rows, the four blocks and the bottom row; no window", () => {
    const { root } = renderMain("monitor");
    expect(allByTestId(root, "top-row")).toHaveLength(1);
    expect(allByTestId(root, "bottom-row")).toHaveLength(1);
    expect(["wave1", "wave2", "wave3"].map((id) => allByTestId(root, `row-${id}`).length)).toEqual([
      1, 1, 1,
    ]);
    expect(
      ["ecgBlock", "spo2Block", "prBlock", "co2Block", "nibpBlock"].map(
        (id) => allByTestId(root, `block-${id}`).length,
      ),
    ).toEqual([1, 1, 1, 1, 1]);
    expect(allByTestId(root, "therapy-window")).toHaveLength(0);
    expect(allByTestId(root, "pacer-window")).toHaveLength(0);
    expect(byTestId(root, "main-screen").getAttribute("data-mode")).toBe("monitor");
  });

  it("D3-SCR-007 D3-SCR-008 D3-SCR-009 D3-SCR-010 the separators of Monitor mode, in the separator token", () => {
    const { root } = renderMain("monitor");
    expect(separators(root)).toEqual(
      [
        "534..534 x 47..424",
        "535..799 x 140..140",
        "689..689 x 141..234",
        "535..799 x 235..235",
        "535..799 x 329..329",
        "0..799 x 425..425",
      ].sort(),
    );
    for (const separator of allByTestId(root, "separator")) {
      expect(separator.getAttribute("fill")).toBe(FULL.separator);
    }
    expect(boxOfRect(byTestId(root, "top-separator"))).toEqual({
      left: 0,
      top: 45,
      right: 799,
      bottom: 46,
    });
  });

  it("D3-SCR-009 D3-SCR-015 D3-SCR-017 D3-SCR-018 the bottom separator: absent below a window that reaches y 424, x 534..799 with an auxiliary row, full width in Monitor", () => {
    const bottom = (root: HTMLElement): readonly string[] =>
      separators(root).filter((line) => line.endsWith("x 425..425"));
    expect(bottom(renderMain("monitor").root)).toEqual(["0..799 x 425..425"]);
    cleanup();
    expect(bottom(renderMain("manual").root)).toEqual([]);
    cleanup();
    expect(bottom(renderMain("manual", profile({ manual: { monitorPara: "co2" } })).root)).toEqual([
      "534..799 x 425..425",
    ]);
    cleanup();
    expect(bottom(renderMain("pacer").root)).toEqual([]);
  });

  it("D3-SCR-047 D3-SCR-017 Manual Defib without an auxiliary row: the ECG row and block y 47..257 and the therapy window labelled Manual y 259..424", () => {
    const { root } = renderMain("manual");
    expect(allByTestId(root, "row-wave2")).toHaveLength(0);
    expect(allByTestId(root, "row-auxWave")).toHaveLength(0);
    expect(boxOfRect(byTestId(root, "window-fill"))).toEqual({
      left: 0,
      top: 259,
      right: 799,
      bottom: 424,
    });
    expect(byTestId(root, "window-text-mode").textContent).toBe("Manual");
    expect(allByTestId(root, "block-ecgBlock")).toHaveLength(1);
    expect(allByTestId(root, "block-co2Block")).toHaveLength(0);
  });

  it("D3-SCR-015 D3-SCR-016 AED with an auxiliary CO2 row: the therapy window y 163..328 labelled AED, the CO2 row with its block", () => {
    const { root } = renderMain("aed", profile({ manual: { monitorPara: "co2" } }));
    expect(boxOfRect(byTestId(root, "window-fill"))).toEqual({
      left: 0,
      top: 163,
      right: 799,
      bottom: 328,
    });
    expect(byTestId(root, "window-text-mode").textContent).toBe("AED");
    expect(allByTestId(root, "row-auxWave")).toHaveLength(1);
    expect(allByTestId(root, "block-co2Block")).toHaveLength(1);
  });

  it("D3-SCR-018 D3-SCR-049 Pacer mode: two rows, the ECG block and the blocks of the pleth, the pacer window y 307..424", () => {
    const { root } = renderMain("pacer");
    expect(boxOfRect(byTestId(root, "window-fill"))).toEqual({
      left: 0,
      top: 307,
      right: 799,
      bottom: 424,
    });
    expect(allByTestId(root, "row-wave2")).toHaveLength(1);
    expect(allByTestId(root, "row-wave3")).toHaveLength(0);
    expect(
      ["ecgBlock", "spo2Block", "prBlock", "co2Block"].map(
        (id) => allByTestId(root, `block-${id}`).length,
      ),
    ).toEqual([1, 1, 1, 0]);
  });

  it("D3-SCR-011 no region has a background fill: every filled rectangle is a separator, a window, a label or a symbol", () => {
    const { root } = renderMain("monitor");
    const fills = new Set(
      [...root.querySelectorAll("svg rect")].map((rect) => rect.getAttribute("fill")),
    );
    expect(fills.has(FULL.background)).toBe(false);
  });

  it("D3-SCR-029 the top row has only the category, the date and time, the battery and the alarm message of the unconnected patient", () => {
    const { root } = renderMain("monitor");
    const top = byTestId(root, "top-row");
    expect([...top.querySelectorAll("text")].map((text) => text.textContent)).toEqual([
      "Adu",
      "1970-01-01 00:00:04",
      "ECG Lead Off",
    ]);
    expect(allByTestId(top, "alarm-status-symbol")).toHaveLength(0);
    expect(allByTestId(top, "paced-symbol")).toHaveLength(0);
  });
});

describe("MonitorD3 main screen texts from the machine and the clock", () => {
  it("D3-SCR-023 D3-SET-013 D3-PWR-093 the date and time show in the order of general.dateFormat and change at the whole second", () => {
    for (const [format, expected] of [
      ["yyyy-mm-dd", "1970-01-01 00:00:04"],
      ["mm-dd-yyyy", "01-01-1970 00:00:04"],
      ["dd-mm-yyyy", "01-01-1970 00:00:04"],
    ] as const) {
      const { root } = renderMain("monitor", profile({ general: { dateFormat: format } }));
      expect(byTestId(root, "date-time").textContent).toBe(expected);
      cleanup();
    }
    const { root, advance } = renderMain("monitor");
    advance(999);
    expect(byTestId(root, "date-time").textContent).toBe("1970-01-01 00:00:04");
    advance(1);
    expect(byTestId(root, "date-time").textContent).toBe("1970-01-01 00:00:05");
  });

  it("D3-SCR-051 D3-PWR-090 the runtime counts from the switch-on turn in whole seconds and keeps counting through a mode change", () => {
    const { root, rig, send, advance } = renderMain("monitor");
    expect(byTestId(root, "runtime").textContent).toBe("00:04");
    advance(1000);
    expect(byTestId(root, "runtime").textContent).toBe("00:05");
    send({ type: "modeKnob.turn", position: "manual" });
    expect(byTestId(root, "runtime").textContent).toBe("00:05");
    advance(5000);
    expect(byTestId(root, "runtime").textContent).toBe("00:10");
    expect(rig.snapshot().context.missionStartedAt).toBe(0);
  });

  it("D3-SCR-021 D3-PWR-080 the category is Adu or Ped by the profile and the category in force", () => {
    const { root } = renderMain("monitor", profile({ general: { patientCategory: "pediatric" } }));
    expect(byTestId(root, "category").textContent).toBe("Ped");
  });

  it("D3-SCR-040 D3-PWR-081 D3-PWR-082 the limits follow the patient category in force: a category.set to Ped changes the ECG block from 120 / 50 to 160 / 75 and the NIBP block to 120 / 70 while the profile stays adult", () => {
    const { root, rig, send } = renderMain("monitor");
    const limits = (id: string): readonly (string | null)[] => {
      const block = byTestId(root, `block-${id}`);
      return [byTestId(block, "limit-high").textContent, byTestId(block, "limit-low").textContent];
    };
    expect(limits("ecgBlock")).toEqual(["120", "50"]);
    send({ type: "category.set", category: "pediatric" });
    expect(rig.snapshot().context.profile.general.patientCategory).toBe("adult");
    expect(byTestId(root, "category").textContent).toBe("Ped");
    expect(limits("ecgBlock")).toEqual(["160", "75"]);
    expect(limits("nibpBlock")).toEqual(["120", "70"]);
    send({ type: "category.set", category: "adult" });
    expect(limits("ecgBlock")).toEqual(["120", "50"]);
  });

  it("D3-SCR-022 the paced symbol is drawn while ecg.paced is yes", () => {
    expect(
      allByTestId(renderMain("monitor", profile({ ecg: { paced: true } })).root, "paced-symbol"),
    ).toHaveLength(1);
    cleanup();
    expect(allByTestId(renderMain("monitor").root, "paced-symbol")).toHaveLength(0);
  });

  it("D3-SCR-028 D3-PWR-043 the battery symbol follows the charge: full 5 segments, 15 % one segment, no battery crossed out", () => {
    const segments = (setup: MonitorD3SetupProfile): number =>
      allByTestId(renderMain("monitor", setup).root, "battery-segment").length;
    expect(segments(withBattery(100, withMains(true)))).toBe(5);
    cleanup();
    expect(segments(withBattery(15, withMains(true)))).toBe(1);
    cleanup();
    expect(segments(withBattery(5, withMains(true)))).toBe(0);
    cleanup();
    const absent = renderMain("monitor", withBattery("absent", withMains(true)));
    expect(byTestId(absent.root, "battery").getAttribute("data-symbol")).toBe("absent");
  });

  it("D3-SCR-052 D3-MSG-004 the prompt area shows the text the message model selects: the Not Implemented notice for 3 s, then nothing", () => {
    const { root, send, advance } = renderMain("monitor");
    expect(allByTestId(root, "prompt")).toHaveLength(0);
    send({ type: "notice.show" });
    expect(byTestId(root, "prompt").textContent).toBe("Not Implemented");
    advance(2999);
    expect(byTestId(root, "prompt").textContent).toBe("Not Implemented");
    advance(1);
    expect(allByTestId(root, "prompt")).toHaveLength(0);
  });

  it("D3-SCR-057 D3-CTL-022 the Monitor labels are Freeze, Trends and Alarm Reset (D3-ALM-160); Manual Defib labels Enter Sync (D3-MAN-056); AED labels High Contrast (D3-AED-091); Pacer without the pads labels Alarm Reset only (D3-PAC-027)", () => {
    const texts = (root: HTMLElement): readonly string[] =>
      allByTestId(root, "soft-label-text").map((text) => text.textContent);
    expect(texts(renderMain("monitor").root)).toEqual(["Freeze", "Trends", "Alarm Reset"]);
    cleanup();
    expect(texts(renderMain("manual").root)).toEqual(["Enter Sync"]);
    cleanup();
    // D3-AED-090: `High Contrast` is two lines; the voice-volume key is an icon without text; `soft1` is blank while the pads are asked for.
    expect(texts(renderMain("aed").root)).toEqual(["High", "Contrast"]);
    cleanup();
    expect(texts(renderMain("pacer").root)).toEqual(["Alarm Reset"]);
  });

  it("D3-SCR-058 a label changes in the frame its owner's state changes: a mode change from Monitor to Manual Defib replaces Freeze and Trends by Enter Sync at once", () => {
    const { root, send } = renderMain("monitor");
    expect(allByTestId(root, "soft-label-text")).toHaveLength(3);
    send({ type: "modeKnob.turn", position: "manual" });
    expect(allByTestId(root, "soft-label-text").map((text) => text.textContent)).toEqual([
      "Enter Sync",
    ]);
  });
});

describe("MonitorD3 main screen palettes and brightness", () => {
  it("D3-SCR-085 D3-SET-020 D3-PWR-092 every switch-on uses display.highContrast: the palette is the full colour with false and the high contrast with true", () => {
    const full = renderMain("monitor");
    expect(full.root.getAttribute("data-palette")).toBe("fullColour");
    expect(allByTestId(full.root, "block-label")[0]?.getAttribute("fill")).toBe(FULL.ecg);
    cleanup();
    const high = renderMain("monitor", profile({ display: { highContrast: true } }));
    expect(high.root.getAttribute("data-palette")).toBe("highContrast");
    expect(allByTestId(high.root, "block-label")[0]?.getAttribute("fill")).toBe(HIGH.ecg);
    expect(high.root.style.backgroundColor).toBe("rgb(255, 255, 255)");
  });

  it("D3-SCR-085 D3-SCR-119 a switch is a trainee.settingsChanged with the flag toggled: every element is drawn in the other palette in the frame of the change, and the mode, the rows and the texts stay", () => {
    const { root, rig, send } = renderMain("monitor");
    const before = [...root.querySelectorAll("[data-testid]")].map((element) =>
      element.getAttribute("data-testid"),
    );
    const textsBefore = [...root.querySelectorAll("text")].map((text) => text.textContent);
    send({
      type: "trainee.settingsChanged",
      settings: { ...rig.snapshot().context.traineeSettings, highContrast: true },
    });
    expect(root.getAttribute("data-palette")).toBe("highContrast");
    expect(root.style.backgroundColor).toBe("rgb(255, 255, 255)");
    expect(byTestId(root, "date-time").getAttribute("fill")).toBe(HIGH.text);
    expect(allByTestId(root, "limit-high")[0]?.getAttribute("fill")).toBe(HIGH.ecgDim);
    expect(byTestId(root, "main-screen").getAttribute("data-mode")).toBe("monitor");
    expect(
      [...root.querySelectorAll("[data-testid]")].map((element) =>
        element.getAttribute("data-testid"),
      ),
    ).toEqual(before);
    expect([...root.querySelectorAll("text")].map((text) => text.textContent)).toEqual(textsBefore);
    send({
      type: "trainee.settingsChanged",
      settings: { ...rig.snapshot().context.traineeSettings, highContrast: false },
    });
    expect(root.getAttribute("data-palette")).toBe("fullColour");
    expect(byTestId(root, "date-time").getAttribute("fill")).toBe(FULL.text);
  });

  it("D3-SCR-085 the palette stays through mode changes", () => {
    const { root, rig, send } = renderMain("monitor");
    send({
      type: "trainee.settingsChanged",
      settings: { ...rig.snapshot().context.traineeSettings, highContrast: true },
    });
    send({ type: "modeKnob.turn", position: "manual" });
    expect(root.getAttribute("data-palette")).toBe("highContrast");
    expect(byTestId(root, "window-fill").getAttribute("fill")).toBe(HIGH.therapyBg);
  });

  it("D3-SCR-079 D3-SCR-088 the brightness level in force draws the overlay: the factory level 8 is opacity 0, and a change is drawn at once", () => {
    const { root, rig, send } = renderMain("monitor");
    expect(Number(htmlByTestId(root, "brightness-overlay").style.opacity)).toBe(0);
    send({
      type: "trainee.settingsChanged",
      settings: { ...rig.snapshot().context.traineeSettings, brightness: 1 },
    });
    expect(Number(htmlByTestId(root, "brightness-overlay").style.opacity)).toBeCloseTo(0.35, 10);
    send({
      type: "trainee.settingsChanged",
      settings: { ...rig.snapshot().context.traineeSettings, brightness: 10 },
    });
    expect(Number(htmlByTestId(root, "brightness-overlay").style.opacity)).toBe(0);
  });

  it("D3-SCR-088 the overlay applies in both palettes over the main screen", () => {
    for (const highContrast of [false, true]) {
      const { root } = renderMain("monitor", profile({ display: { highContrast, brightness: 3 } }));
      expect(Number(htmlByTestId(root, "brightness-overlay").style.opacity)).toBeCloseTo(0.25, 10);
      cleanup();
    }
  });
});

describe("MonitorD3 main screen with a panel open", () => {
  it("D3-SCR-019 D3-SCR-038 a panel covers the main area from y 191: the main area is cut there, the bottom row stays drawn and the sweeps are cut at the panel and run on", () => {
    const { root } = renderMain("monitor", withMains(true), true);
    const area = byTestId(root, "main-area");
    expect(area.getAttribute("data-covered-from")).toBe("191");
    expect(area.getAttribute("clip-path")).toBe("url(#main-area-cut)");
    expect(byTestId(root, "main-area-cut").getAttribute("height")).toBe("144");
    expect(htmlByTestId(root, "sweeps").style.height).toBe("191px");
    expect(allByTestId(root, "sweep-canvas")).toHaveLength(3);
    expect(allByTestId(root, "bottom-row")).toHaveLength(1);
    expect(separators(root)).toContain("0..799 x 425..425");
  });

  it("D3-SCR-019 Manual Defib with a panel open has no therapy window and no auxiliary row; wave1 and the ECG block are y 47..190", () => {
    const { root } = renderMain("manual", profile({ manual: { monitorPara: "co2" } }), true);
    expect(allByTestId(root, "therapy-window")).toHaveLength(0);
    expect(allByTestId(root, "row-auxWave")).toHaveLength(0);
    // wave1 and the layer of its R-wave markers (D3-SYN-008).
    expect(allByTestId(root, "sweep-canvas")).toHaveLength(2);
    expect(allHtmlByTestId(root, "sweep-canvas")[0]?.style.height).toBe("144px");
  });

  it("D3-SCR-038 without a panel nothing is cut", () => {
    const { root } = renderMain("monitor");
    const area = byTestId(root, "main-area");
    expect(area.getAttribute("clip-path")).toBeNull();
    expect(htmlByTestId(root, "sweeps").style.height).toBe("480px");
  });
});

describe("MonitorD3 main screen sweeps and rows", () => {
  it("D3-SCR-020 D3-SCR-118 a mode change shows the rows of the new mode: wave1 keeps its write position and takes the new height", () => {
    const { root, rig, send, advance } = renderMain("monitor");
    advance(3000);
    send({ type: "modeKnob.turn", position: "manual" });
    expect(rowOriginOf(rig.snapshot(), "wave1")).toBe(0);
    expect(allByTestId(root, "sweep-canvas")).toHaveLength(2);
    expect(allHtmlByTestId(root, "sweep-canvas")[0]?.style.height).toBe("211px");
  });

  it("D3-SCR-004 D3-SCR-012 the canvas of every row is x 12..524 and exactly the height of its row", () => {
    const { root } = renderMain("monitor");
    expect(
      allHtmlByTestId(root, "sweep-canvas").map((canvas) => [
        canvas.style.left,
        canvas.style.top,
        canvas.style.width,
        canvas.style.height,
      ]),
    ).toEqual([
      ["12px", "47px", "513px", "129px"],
      ["12px", "176px", "513px", "130px"],
      ["12px", "306px", "513px", "119px"],
    ]);
  });
});
