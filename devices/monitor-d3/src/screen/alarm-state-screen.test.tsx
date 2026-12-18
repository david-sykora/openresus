import { cleanup, render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { withLimit, withRowEnabled } from "../alarm/alarm-settings-update.js";
import { limitsOf } from "../alarm/alarm-settings.js";
import { brightnessOf, paletteOf } from "../machine/index.js";
import { createRunningRig, withMains } from "../machine/machine-rig.test-support.js";
import { quietCo2 } from "../machine/monitoring.test-support.js";
import { ManualScheduler, installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { Screen } from "./Screen.js";
import { allByTestId, htmlByTestId, translator } from "./screen.test-support.js";

import type { MachineSnapshot, MonitorD3Event } from "../machine/index.js";
import type { MachineRig } from "../machine/machine-rig.test-support.js";

beforeEach(installCanvasStub);
afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** A rendered main screen that follows a rig. */
interface Rendered {
  readonly root: HTMLElement;
  readonly rig: MachineRig;
  readonly send: (event: MonitorD3Event) => void;
}

function profileWith(alarms: Partial<MonitorD3SetupProfile["alarms"]>): MonitorD3SetupProfile {
  const base = withMains(true);
  return { ...base, alarms: { ...base.alarms, ...alarms } };
}

function renderMain(
  position: "monitor" | "manual" | "pacer" | "aed",
  setup: MonitorD3SetupProfile = withMains(true),
): Rendered {
  const rig = createRunningRig(position, { setup });
  quietCo2(rig);
  const [snapshot, setSnapshot] = createSignal<MachineSnapshot>(rig.snapshot());
  const [tick, setTick] = createSignal(rig.clock.now());
  const container = render(() => (
    <Screen
      view="main"
      powerState="on"
      powered
      palette={paletteOf(snapshot())}
      brightness={brightnessOf(snapshot())}
      countdown={10}
      i18n={translator()}
      main={{
        snapshot,
        tick,
        clock: rig.clock,
        scheduler: new ManualScheduler(),
        panelOpen: false,
      }}
    />
  )).container;
  return {
    root: htmlByTestId(container, "monitor-d3-screen"),
    rig,
    send: (event): void => {
      rig.send(event);
      setSnapshot(rig.snapshot());
      setTick(rig.clock.now());
    },
  };
}

function labels(root: HTMLElement): readonly string[] {
  return allByTestId(root, "soft-label-text").map((text) => text.textContent);
}

/** The limits the blocks draw, as text. */
interface LimitTexts {
  readonly high: readonly string[];
  readonly low: readonly string[];
}

function limitTexts(root: HTMLElement): LimitTexts {
  return {
    high: allByTestId(root, "limit-high").map((text) => text.textContent),
    low: allByTestId(root, "limit-low").map((text) => text.textContent),
  };
}

describe("MonitorD3 soft3 and the alarm state (D3-ALM-160)", () => {
  it("D3-ALM-160 D3-SCR-057 soft3 reads Alarm Reset in Monitor mode while the state is normal or audioOff, in the soft-key look of Freeze and Trends", () => {
    const monitor = renderMain("monitor");
    expect(labels(monitor.root)).toEqual(["Freeze", "Trends", "Alarm Reset"]);
    const audioOff = renderMain("monitor", profileWith({ audioOff: "enabled" }));
    audioOff.send({ type: "alarm.volumeSet", volume: 0 });
    expect(audioOff.rig.snapshot().context.alarmState.name).toBe("audioOff");
    expect(labels(audioOff.root)).toEqual(["Freeze", "Trends", "Alarm Reset"]);
    const kinds = allByTestId(monitor.root, "soft-label").map((node) =>
      node.getAttribute("data-kind"),
    );
    expect(new Set(kinds).size).toBe(1);
  });

  it("D3-ALM-160 D3-SCR-057 soft3 is blank while paused and while off, in Monitor, Pacer and Manual Defib mode, and in AED mode", () => {
    const paused = renderMain("monitor");
    paused.send({ type: "key.alarmPause" });
    expect(labels(paused.root)).toEqual(["Freeze", "Trends"]);
    paused.send({ type: "key.alarmPause" });
    expect(labels(paused.root)).toEqual(["Freeze", "Trends", "Alarm Reset"]);
    const permanent = renderMain("monitor", profileWith({ pauseTime: "permanent" }));
    permanent.send({ type: "key.alarmPause" });
    expect(permanent.rig.snapshot().context.alarmState.name).toBe("off");
    expect(labels(permanent.root)).toEqual(["Freeze", "Trends"]);
    const pacer = renderMain("pacer");
    expect(labels(pacer.root)).toEqual(["Alarm Reset"]);
    pacer.send({ type: "key.alarmPause" });
    expect(labels(pacer.root)).toEqual([]);
    const manual = renderMain("manual");
    expect(labels(manual.root)).toEqual(["Enter Sync"]);
    const aed = renderMain("aed");
    expect(labels(aed.root)).not.toContain("Alarm Reset");
  });

  it("D3-ALM-160 D3-MAN-056 D3-PAC-026 Manual Defib mode shows Alarm Reset in the frame sync is entered, blank again after Exit Sync", () => {
    const manual = renderMain("manual");
    expect(labels(manual.root)).toEqual(["Enter Sync"]);
    manual.send({ type: "sync.enter" });
    manual.send({ type: "sync.confirm" });
    expect(labels(manual.root)).toEqual(["Exit Sync", "Alarm Reset"]);
    manual.send({ type: "sync.exit" });
    expect(labels(manual.root)).toEqual(["Enter Sync"]);
  });

  it("D3-ALM-160 D3-CTL-022 D3-CTL-023 a press on the blank soft3 does nothing: no tone, no notice, no change of the alarms", () => {
    const rendered = renderMain("monitor");
    rendered.send({ type: "key.alarmPause" });
    const plays = rendered.rig.sound.plays.length;
    const runtime = rendered.rig.snapshot().context.alarms;
    rendered.send({ type: "press.soft3" });
    expect(rendered.rig.sound.plays).toHaveLength(plays);
    expect(rendered.rig.snapshot().context.alarms).toBe(runtime);
    expect(rendered.rig.snapshot().context.alarmState.name).toBe("paused");
    expect(allByTestId(rendered.root, "prompt")).toHaveLength(0);
  });
});

describe("MonitorD3 block limits and alarms.showLimits (D3-ALM-012)", () => {
  it("D3-ALM-012 D3-SET-217 with showLimits Yes (factory) the blocks draw the limits in force of the category: adult HR 120/50, SpO2 100/90, EtCO2 50/25, NIBP 160/90", () => {
    const rendered = renderMain("monitor");
    expect(limitTexts(rendered.root)).toEqual({
      high: ["120", "100", "50", "160"],
      low: ["50", "90", "25", "90"],
    });
  });

  it("D3-ALM-012 D3-SET-217 with showLimits No no block draws a limit and the alarms work unchanged", () => {
    const rendered = renderMain("monitor", profileWith({ showLimits: false }));
    expect(limitTexts(rendered.root)).toEqual({ high: [], low: [] });
    expect(rendered.rig.snapshot().context.traineeSettings.alarms.showLimits).toBe(false);
    rendered.send({
      type: "trainee.settingsChanged",
      settings: {
        ...rendered.rig.snapshot().context.traineeSettings,
        alarms: withLimit(
          rendered.rig.snapshot().context.traineeSettings.alarms,
          "hr",
          "adult",
          "high",
          119,
        ),
      },
    });
    expect(limitTexts(rendered.root)).toEqual({ high: [], low: [] });
  });

  it("D3-ALM-012 D3-SET-200 the paediatric category draws its own limits and a category change shows them in the same frame", () => {
    const rendered = renderMain("monitor");
    rendered.send({ type: "category.set", category: "pediatric" });
    expect(limitTexts(rendered.root).high).toEqual(["160", "100", "50", "120"]);
    expect(limitTexts(rendered.root).low).toEqual(["75", "90", "25", "70"]);
  });

  it("D3-ALM-012 a limit changed by an update function shows the new value in the same frame; a row switched Off draws the cross in place of its limits", () => {
    const rendered = renderMain("monitor");
    const settings = rendered.rig.snapshot().context.traineeSettings;
    rendered.send({
      type: "trainee.settingsChanged",
      settings: { ...settings, alarms: withLimit(settings.alarms, "hr", "adult", "high", 119) },
    });
    expect(limitTexts(rendered.root).high[0]).toBe("119");
    const next = rendered.rig.snapshot().context.traineeSettings;
    rendered.send({
      type: "trainee.settingsChanged",
      settings: { ...next, alarms: withRowEnabled(next.alarms, "hr", false) },
    });
    expect(limitTexts(rendered.root).high).toEqual(["100", "50", "160"]);
  });

  it("D3-ALM-027 D3-SET-208 FiCO2 has a high limit only, drawn in no block", () => {
    const settings = createRunningRig("monitor").snapshot().context.traineeSettings.alarms;
    expect(limitsOf(settings, "fico2", "adult")).toEqual({ high: 4, low: undefined });
    expect(limitsOf(settings, "fico2", "pediatric")).toEqual({ high: 4, low: undefined });
    expect(limitTexts(renderMain("monitor").root).high).not.toContain("4");
  });
});
