import { describe, expect, it } from "vitest";

import { MONITOR_C3_LANGUAGES } from "@openresus/protocol";

import { catalogueText } from "../catalogue.test-support.js";
import { BLANK_LINE } from "../menus/softkey-label.js";
import { remainingMinutes } from "../power/battery-model.js";
import {
  ecg12Rig,
  editRow,
  openPreview,
  toAnalysing,
  toDialog,
  toReady,
} from "./ecg12-rig.test-support.js";
import {
  click,
  dialPress,
  hold,
  powerOn,
  profileWith,
  rotate,
  send,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { TEST_HOOKS } from "./hooks.test-support.js";
import { ecg12DisplayOf } from "./selectors/ecg12.js";
import { ledsOf } from "./selectors/leds.js";
import { menuModelOf } from "./selectors/menu-model.js";
import { fillCodePlaces, messageLineOf } from "./selectors/message-line.js";
import { paletteOf } from "./selectors/palette.js";
import { powerBlockOf } from "./selectors/power-block.js";
import { screenOf } from "./selectors/screen.js";
import { softkeyLineOf } from "./selectors/softkeys.js";
import { statusLineOf } from "./selectors/status-line.js";

import type { Harness } from "./harness.test-support.js";

describe("selectors are pure functions of the state and the clock", () => {
  it("C3-MSG-015 returns the same message line, status line and screen for the same snapshot and time", () => {
    const harness = startMachine({ hooks: TEST_HOOKS });
    powerOn(harness);
    send(harness, { type: "msg.add", key: "notImplemented" });
    send(harness, { type: "msg.add", key: "co2SensorLoose" });
    const snapshot = snapshotOf(harness);
    expect(messageLineOf(snapshot)).toEqual(messageLineOf(snapshot));
    expect(statusLineOf(snapshot)).toEqual(statusLineOf(snapshot));
    expect(screenOf(snapshot)).toEqual(screenOf(snapshot));
    expect(softkeyLineOf(snapshot)).toEqual(softkeyLineOf(snapshot));
  });

  it("C3-MSG-015 reads the injected clock: the notice leaves the line when the clock passes its end, with no event", () => {
    const harness = startMachine();
    powerOn(harness);
    send(harness, { type: "msg.add", key: "notImplemented" });
    const snapshot = snapshotOf(harness);
    expect(messageLineOf(snapshot)).toBeDefined();
    harness.clock.advanceBy(3000);
    expect(messageLineOf(snapshot)).toBeUndefined();
  });
});

describe("the screen and the palette", () => {
  it("C3-PWR-010 maps the machine state to the screens dark, splash, blank, drawing, home and shutdown", () => {
    const harness = startMachine();
    expect(screenOf(snapshotOf(harness))).toMatchObject({ name: "dark", startup: undefined });
    click(harness, "on");
    expect(screenOf(snapshotOf(harness)).name).toBe("dark");
    harness.clock.advanceBy(3400);
    expect(screenOf(snapshotOf(harness)).name).toBe("splash");
    harness.clock.advanceBy(4200);
    expect(screenOf(snapshotOf(harness)).name).toBe("blank");
    harness.clock.advanceBy(4100);
    expect(screenOf(snapshotOf(harness)).name).toBe("drawing");
    harness.clock.advanceBy(9400);
    expect(screenOf(snapshotOf(harness)).name).toBe("home");
    click(harness, "on");
    click(harness, "soft4");
    expect(screenOf(snapshotOf(harness))).toMatchObject({ name: "shutdown", startup: undefined });
  });

  it("C3-SCR-081 C3-CTL-018 gives the profile palette and the palette after the Monitor hold", () => {
    const harness = startMachine({ setup: profileWith({ display: { colours: "default" } }) });
    powerOn(harness);
    expect(paletteOf(snapshotOf(harness))).toBe("default");
    hold(harness, "monitor", 3000);
    expect(paletteOf(snapshotOf(harness))).toBe("inverted");
  });
});

describe("the power block", () => {
  it("C3-PWR-043 compares the stored minutes with the formula after any change", () => {
    const harness = startMachine();
    powerOn(harness);
    send(harness, { type: "server.setBattery", slot: 2, levelPercent: 61 });
    harness.clock.advanceBy(10_000);
    expect(powerBlockOf(snapshotOf(harness)).minutes).toBe(
      remainingMinutes(snapshotOf(harness).context.slots),
    );
  });
});

describe("the softkey line", () => {
  it("C3-CTL-031 C3-SCR-040 gives seven blank labels while the device is off and during the shutdown image", () => {
    const harness = startMachine({ hooks: TEST_HOOKS });
    expect(softkeyLineOf(snapshotOf(harness))).toEqual({ owner: "none", labels: BLANK_LINE });
    powerOn(harness);
    click(harness, "on");
    click(harness, "soft4");
    expect(softkeyLineOf(snapshotOf(harness))).toEqual({ owner: "none", labels: BLANK_LINE });
  });

  it("C3-CTL-031 gives the labels of the mode, which the areas define, and seven blank labels where none is defined", () => {
    const withHooks = startMachine({ hooks: TEST_HOOKS });
    powerOn(withHooks);
    expect(softkeyLineOf(snapshotOf(withHooks)).labels.map((label) => label.kind)).toEqual([
      "text",
      "text",
      "text",
      "text",
      "text",
      "text",
      "blank",
    ]);
    const bare = startMachine();
    powerOn(bare);
    expect(softkeyLineOf(snapshotOf(bare))).toEqual({ owner: "mode", labels: BLANK_LINE });
  });
});

describe("the LEDs", () => {
  it("C3-CTL-046 follows the state in the same frame as the state change", () => {
    const harness = startMachine();
    expect(ledsOf(snapshotOf(harness))).toEqual({ operating: "off", power: "off", jogdial: "off" });
    send(harness, { type: "server.setMains", on: true });
    expect(ledsOf(snapshotOf(harness)).power).toBe("green");
    powerOn(harness);
    expect(ledsOf(snapshotOf(harness))).toEqual({
      operating: "lit",
      power: "green",
      jogdial: "off",
    });
  });
});

describe("the code places and the menu model", () => {
  it("C3-PWR-082 fills the places of Enter code: _ _ _ _ with the digits entered, ignoring digits beyond four", () => {
    expect(fillCodePlaces("Enter code: _ _ _ _", "")).toBe("Enter code: _ _ _ _");
    expect(fillCodePlaces("Enter code: _ _ _ _", "0")).toBe("Enter code: 0 _ _ _");
    expect(fillCodePlaces("Enter code: _ _ _ _", "07")).toBe("Enter code: 0 7 _ _");
    expect(fillCodePlaces("Kód: _ _ _ _", "0789")).toBe("Kód: 0 7 8 9");
    expect(fillCodePlaces("Enter code: _ _ _ _", "07890")).toBe("Enter code: 0 7 8 9");
  });

  it("C3-SCR-049 C3-SCR-061 names the open menu for the view and nothing when none is open", () => {
    const harness = startMachine({ hooks: TEST_HOOKS });
    powerOn(harness);
    expect(menuModelOf(snapshotOf(harness))).toBeUndefined();
    dialPress(harness);
    expect(menuModelOf(snapshotOf(harness))).toMatchObject({
      kind: "main",
      items: [{ id: "alarms" }, { id: "signals" }, { id: "system" }],
    });
    click(harness, "home");
    rotate(harness, 1);
    dialPress(harness);
    expect(menuModelOf(snapshotOf(harness))).toMatchObject({ kind: "context", field: "curve1" });
  });
});

describe("C3-L12-015 C3-L12-016 C3-L12-035 C3-L12-054 ecg12DisplayOf", () => {
  const LABELS = {
    filling: ["amplUp", "amplDown", "-", "-", "filter", "start*", "cancel"],
    ready: ["amplUp", "amplDown", "-", "-", "filter", "start", "cancel"],
    dialog: ["-", "-", "-", "-", "-", "ok", "-"],
    analysing: ["-", "-", "-", "-", "-", "-", "-"],
    measured: ["config", "-", "cont", "send", "print", "lead22*", "cancel"],
  } as const;

  function shortLabels(harness: Harness): readonly string[] {
    return ecg12DisplayOf(snapshotOf(harness), harness.clock.now()).softkeys.map((label) => {
      if (label.kind !== "text") {
        return "-";
      }
      return (
        label.textKey.replace("device.monitorC3.softkey.", "") + (label.greyed === true ? "*" : "")
      );
    });
  }

  it("C3-L12-015 is closed with the monitoring labels and no times before and after a 12-lead ECG", () => {
    const harness = ecg12Rig();

    const display = ecg12DisplayOf(snapshotOf(harness), harness.clock.now());

    expect(display).toMatchObject({
      state: "closed",
      open: false,
      gain: 1,
      lowPassHz: 150,
      previewStartMs: undefined,
      previewElapsedMs: undefined,
      windowStartMs: undefined,
      centreTextKey: undefined,
      dialog: undefined,
    });
    expect(shortLabels(harness)).toEqual([
      "qrsPt",
      "views",
      "trend",
      "ltEcg",
      "ecg12",
      "nibp",
      "-",
    ]);
  });

  it("C3-L12-015 C3-L12-016 C3-L12-020 the filling preview: Preview..., the start time of the grid, the time since it, Start greyed", () => {
    const harness = ecg12Rig();
    harness.clock.advanceBy(777);
    openPreview(harness);
    const startMs = harness.clock.now();
    harness.clock.advanceBy(4321);

    const display = ecg12DisplayOf(snapshotOf(harness), harness.clock.now());

    expect(display).toMatchObject({
      state: "preview.filling",
      open: true,
      previewStartMs: startMs,
      previewElapsedMs: 4321,
      centreTextKey: "device.monitorC3.msg.ecg12Preview",
      dialog: undefined,
    });
    expect(shortLabels(harness)).toEqual(LABELS.filling);
  });

  it("C3-L12-015 C3-L12-021 C3-L12-016 the ready preview: Ready for D-ECG, the time since the start goes on, Start normal", () => {
    const harness = ecg12Rig();
    toReady(harness);
    harness.clock.advanceBy(2000);

    const display = ecg12DisplayOf(snapshotOf(harness), harness.clock.now());

    expect(display).toMatchObject({
      state: "preview.ready",
      previewElapsedMs: 12_000,
      centreTextKey: "device.monitorC3.msg.ecg12Ready",
    });
    expect(shortLabels(harness)).toEqual(LABELS.ready);
  });

  it("C3-L12-022 C3-L12-023 shows the gain and the low pass after the softkeys", () => {
    const harness = ecg12Rig();
    openPreview(harness);
    click(harness, "soft2");
    click(harness, "soft5");

    expect(ecg12DisplayOf(snapshotOf(harness), 0)).toMatchObject({ gain: 0.5, lowPassHz: 40 });
  });

  it("C3-L12-026 C3-L12-027 the dialog: the saved window, no centre text, the rows with their values, the highlight and the editing", () => {
    const harness = ecg12Rig();
    toReady(harness);
    const pressMs = harness.clock.now();
    click(harness, "soft6");

    const select = ecg12DisplayOf(snapshotOf(harness), harness.clock.now());
    expect(select).toMatchObject({
      state: "patientData.select",
      windowStartMs: pressMs - 10_000,
      centreTextKey: undefined,
      previewElapsedMs: undefined,
    });
    expect(select.dialog).toEqual({
      titleKey: "device.monitorC3.msg.ecg12PatientTitle",
      rows: [
        {
          id: "sex",
          labelKey: "device.monitorC3.msg.ecg12Sex",
          value: { kind: "text", textKey: "device.monitorC3.msg.ecg12Unset" },
          highlighted: true,
          editing: false,
        },
        {
          id: "age",
          labelKey: "device.monitorC3.msg.ecg12Age",
          value: { kind: "text", textKey: "device.monitorC3.msg.ecg12Unset" },
          highlighted: false,
          editing: false,
        },
      ],
    });
    expect(shortLabels(harness)).toEqual(LABELS.dialog);

    editRow(harness, 1, 2);
    dialPress(harness);
    rotate(harness, 1);
    dialPress(harness);
    rotate(harness, 1, 2);
    const edit = ecg12DisplayOf(snapshotOf(harness), harness.clock.now());
    expect(edit.state).toBe("patientData.edit");
    expect(edit.dialog?.rows).toMatchObject([
      { id: "sex", value: { kind: "text", textKey: "device.monitorC3.msg.ecg12Female" } },
      { id: "age", value: { kind: "number", years: 51 }, highlighted: true, editing: true },
    ]);
  });

  it("C3-L12-031 the Male text of the Sex row", () => {
    const harness = ecg12Rig();
    toDialog(harness);
    editRow(harness, 1, 1);

    expect(ecg12DisplayOf(snapshotOf(harness), 0).dialog?.rows.at(0)?.value).toEqual({
      kind: "text",
      textKey: "device.monitorC3.msg.ecg12Male",
    });
  });

  it("C3-L12-031 C3-L12-035 the analysis has no centre text and empty labels, the measured state D-ECG measured and its labels; the saved window stays", () => {
    const harness = ecg12Rig();
    toAnalysing(harness);
    const analysing = ecg12DisplayOf(snapshotOf(harness), harness.clock.now());
    expect(analysing).toMatchObject({
      state: "analysing",
      centreTextKey: undefined,
      dialog: undefined,
    });
    expect(shortLabels(harness)).toEqual(LABELS.analysing);

    harness.clock.advanceBy(2500);
    const measured = ecg12DisplayOf(snapshotOf(harness), harness.clock.now());
    expect(measured).toMatchObject({
      state: "measured",
      centreTextKey: "device.monitorC3.msg.ecg12Measured",
      windowStartMs: analysing.windowStartMs,
    });
    expect(shortLabels(harness)).toEqual(LABELS.measured);
  });

  it("C3-L12-050 a prompt covers the 12-lead ECG labels in the display, and the 12-lead ECG state stays", () => {
    const harness = ecg12Rig();
    toReady(harness);
    click(harness, "on");

    const display = ecg12DisplayOf(snapshotOf(harness), harness.clock.now());

    expect(display.state).toBe("preview.ready");
    expect(shortLabels(harness)).toEqual(["-", "-", "-", "ok", "-", "-", "cancel"]);
  });

  it("C3-L12-054 every text key of the display is in the catalogue in en and cs", () => {
    const keys = [
      "ecg12Speed",
      "ecg12FilterBand",
      "ecg12Preview",
      "ecg12Ready",
      "ecg12Measured",
      "ecg12PatientTitle",
      "ecg12Sex",
      "ecg12Age",
      "ecg12Male",
      "ecg12Female",
      "ecg12Unset",
      "pacerActiveEcg12",
    ];
    for (const locale of MONITOR_C3_LANGUAGES) {
      for (const key of keys) {
        expect(catalogueText(locale, `device.monitorC3.msg.${key}`)?.length, key).toBeGreaterThan(
          0,
        );
      }
    }
    for (const key of [
      "amplUp",
      "amplDown",
      "filter",
      "config",
      "cont",
      "send",
      "print",
      "lead22",
    ]) {
      expect(catalogueText("en", `device.monitorC3.softkey.${key}`)?.length, key).toBeGreaterThan(
        0,
      );
    }
  });
});
