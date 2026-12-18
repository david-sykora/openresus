import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { pacerSoftKeys } from "../input/soft-keys.js";
import { pacerRig, showPatient, startPacing } from "../machine/pacer-rig.test-support.js";
import { pacerFactsOf } from "../pacer/pacer-facts.js";
import { stoppedPacer, runningPacer } from "../pacer/pacer.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { allByTestId, byTestId, nthOf } from "./screen.test-support.js";
import { boxOfCornerPath } from "./svg-geometry.test-support.js";
import { renderRig } from "./ui-render.test-support.js";

import type { PacerRigOptions } from "../machine/pacer-rig.test-support.js";
import type { RenderedScreen } from "./ui-render.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** A rendered Pacer mode screen. */
function render(
  options: PacerRigOptions = {},
  language: "en" | "cs" | "uk" = "en",
): RenderedScreen {
  return renderRig(pacerRig(options), language);
}

/** The texts of the soft-key labels as drawn: one entry per label, its lines joined by `/`. */
function labelsOf(root: Element): readonly string[] {
  return allByTestId(root, "soft-label").map((label) =>
    [...label.querySelectorAll('[data-testid="soft-label-text"]')]
      .map((line) => line.textContent)
      .join("/"),
  );
}

/** The keys of the three slots as the short word after `device.monitorD3.softkey.`. */
function wordsOf(facts: Parameters<typeof pacerSoftKeys>[0]): readonly (string | undefined)[] {
  return pacerSoftKeys(facts).map((slot) =>
    slot.labelKey?.replace("device.monitorD3.softkey.", ""),
  );
}

describe("MonitorD3 pacer soft keys on the screen", () => {
  it.each([
    [
      "stopped, a start condition missing",
      stoppedPacer({}, { cable: true, pads: false, ecgValid: true }),
      [undefined, undefined],
    ],
    ["stopped, ready", stoppedPacer(), ["startPacing", undefined]],
    ["pacing", runningPacer(), ["stopPacing", "fourToOne"]],
    ["pacing with 4:1 held", { ...runningPacer(), held: true }, ["stopPacing", "fourToOne"]],
  ] as const)(
    "D3-PAC-026 D3-PAC-027 D3-PAC-028 %s: soft1 and soft2 as the table of 09, soft3 Alarm Reset while the alarm state offers it and blank in off",
    (_state, pacer, [first, second]) => {
      expect(wordsOf(pacerFactsOf(pacer, true))).toEqual([first, second, "alarmReset"]);
      expect(wordsOf(pacerFactsOf(pacer, false))).toEqual([first, second, undefined]);
    },
  );

  it("D3-PAC-026 outside Pacer mode the pacer slots are blank", () => {
    expect(wordsOf(undefined)).toEqual([undefined, undefined, undefined]);
  });

  it("D3-PAC-026 D3-PAC-027 D3-SCR-053 the labels as drawn: stopped without the pads only Alarm Reset in soft3, ready Start Pacing and Alarm Reset", () => {
    const missing = render({ pads: false });
    expect(labelsOf(missing.root)).toEqual(["Alarm Reset"]);
    cleanup();
    const ready = render();
    expect(labelsOf(ready.root)).toEqual(["Start Pacing", "Alarm Reset"]);
    const fills = allByTestId(ready.root, "soft-label-fill");
    expect(boxOfCornerPath(nthOf(fills, 0).getAttribute("d") ?? "")).toMatchObject({
      left: 464,
      right: 565,
    });
    expect(boxOfCornerPath(nthOf(fills, 1).getAttribute("d") ?? "")).toMatchObject({
      left: 694,
      right: 795,
    });
  });

  it("D3-PAC-028 D3-PAC-030 the labels change in the frame the state changes: Stop Pacing and 4:1 while pacing, Start Pacing after the stop", () => {
    const screen = render();
    startPacing(screen.rig);
    screen.refresh();
    expect(labelsOf(screen.root)).toEqual(["Stop Pacing", "4:1", "Alarm Reset"]);
    screen.send({ type: "pacer.stop" });
    expect(labelsOf(screen.root)).toEqual(["Start Pacing", "Alarm Reset"]);
  });

  it("D3-PAC-027 Start Pacing appears as soon as the last missing condition is met", () => {
    const screen = render({ pads: false });
    expect(labelsOf(screen.root)).toEqual(["Alarm Reset"]);
    showPatient(screen.rig, { attachments: { pads: true } });
    screen.refresh();
    expect(labelsOf(screen.root)).toEqual(["Start Pacing", "Alarm Reset"]);
  });

  it("D3-PAC-017 D3-SCR-058 the labels stay drawn while a menu panel is open", () => {
    const screen = render();
    screen.send({ type: "press.menu" });
    expect(screen.rig.snapshot().context.panel).toBeDefined();
    expect(labelsOf(screen.root)).toEqual(["Start Pacing", "Alarm Reset"]);
    expect(byTestId(screen.root, "main-area").getAttribute("data-covered-from")).toBe("191");
  });

  it.each([
    ["cs", ["Spustit/stimulaci", "Reset alarmu"], ["Zastavit/stimulaci", "4:1", "Reset alarmu"]],
    ["uk", ["Старт стим.", "Скид. трив."], ["Стоп стим.", "4:1", "Скид. трив."]],
  ] as const)(
    "D3-PAC-028 D3-MSG-011 OQ-2469 the pacer labels in %s: two lines for the long words, the same keys",
    (language, ready, pacing) => {
      const screen = render({}, language);
      expect(labelsOf(screen.root)).toEqual(ready);
      startPacing(screen.rig);
      screen.refresh();
      expect(labelsOf(screen.root)).toEqual(pacing);
    },
  );
});
