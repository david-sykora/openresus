import { expect, test } from "../fixtures/test.js";
import {
  advanceInSteps,
  advanceTogether,
  openD3WithInstructor,
} from "../support/monitor-d3-steps.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

import type { MonitorD3Page } from "../pages/monitor-d3.page.js";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-d3";

/**
 * The capture time after the turn of the knob: past the start-up (2.0 s) and the lamp test (2 x 1.0
 * s) and 0.25 s after a whole second of the runtime; the date and time lie 0.25 s from theirs. The
 * page clock stays there while the test presses keys, so the notice (3.0 s) and the mark (5.0 s)
 * are far from their ends and the sweeps do not move. The sweeps are drawn in steps of 0.4 s.
 */
const CAPTURE_MS = 6250;
const STEP_MS = 400;

/** The texts at the capture (D3-SCR-023, D3-SCR-051, OQ-2403). */
const RUNTIME_AT_CAPTURE = "00:06";
const DATE_TIME_AT_CAPTURE = "2026-01-01 12:00:06";

type ServerControl = Parameters<typeof advanceInSteps>[1];

test.beforeEach(() => {
  requireVisualContainer();
});

/** Switches on into a mode with a profile and runs to the capture time. */
async function runTo(
  page: Parameters<typeof openD3WithInstructor>[0],
  serverControl: ServerControl,
  profile: string,
  label: string,
): Promise<MonitorD3Page> {
  const { device } = await openD3WithInstructor(page, serverControl, profile);
  await device.turnTo(label);
  await advanceInSteps(device, serverControl, CAPTURE_MS, STEP_MS);
  await expect(device.runtime()).toHaveText(RUNTIME_AT_CAPTURE);
  await expect(device.dateTime()).toHaveText(DATE_TIME_AT_CAPTURE);
  return device;
}

/**
 * The sweeps paint on a frame of the page clock, so after the switch the clock moves by 100 ms:
 * the traces are drawn in the palette in force. The capture then lies at 6.35 s, still 150 ms
 * from the whole seconds of the runtime and of the date and time.
 */
const PALETTE_FRAME_MS = 100;

/** Switches the palette with the item of the main menu (D3-SCR-078) and lets the sweeps repaint. */
async function toggleHighContrast(
  device: MonitorD3Page,
  serverControl: ServerControl,
): Promise<void> {
  await device.pressKey("Menu");
  await device.turnKnob(5);
  await device.pressKnob();
  await advanceTogether(device, serverControl, PALETTE_FRAME_MS);
}

test("D3-SCR-059 D3-SCR-060 D3-SCR-062 monitor-d3-cursor-monitor-home baseline: Monitor mode with the cursor on the patient category, a 2 px white outline with a 1 px dark blue line inside it x 4..72 y 1..21", async ({
  page,
  serverControl,
}) => {
  const device = await runTo(page, serverControl, "factory", "Monitor");
  await expect(device.cursor()).toHaveAttribute("data-cursor", "category");
  await device.unlockAudio();
  await expectScreenshot(page, "cursor-monitor-home", PREFIX);
});

test("D3-SCR-063 MN02 MN03 monitor-d3-cursor-category-edit baseline: the category in edit, its box filled focusEditFill with the other value Ped in white and the outline kept", async ({
  page,
  serverControl,
}) => {
  const device = await runTo(page, serverControl, "factory", "Monitor");
  await device.pressKnob();
  await device.turnKnob(1);
  await expect(device.cursor()).toHaveAttribute("data-editing", "true");
  await device.unlockAudio();
  await expectScreenshot(page, "cursor-category-edit", PREFIX);
});

test("D3-SCR-067 D3-SCR-077 D3-OPT-030 D3-OPT-031 monitor-d3-menu-main baseline: Main Menu over the lower screen, six buttons in three rows of two columns with the focus on Alarm Setup >>, Exit alone in the footer, the cursor hidden", async ({
  page,
  serverControl,
}) => {
  const device = await runTo(page, serverControl, "factory", "Monitor");
  await device.pressKey("Menu");
  await expect(device.panel()).toHaveAttribute("data-menu", "main");
  await device.unlockAudio();
  await expectScreenshot(page, "menu-main", PREFIX);
});

test("D3-SCR-019 D3-SCR-077 monitor-d3-menu-main-manual baseline: Main Menu in Manual Defib mode, the therapy window and the auxiliary row not drawn, the ECG row and block y 47..190", async ({
  page,
  serverControl,
}) => {
  const device = await runTo(page, serverControl, "factory", "Manual Defib");
  await device.pressKey("Menu");
  await expect(device.panel()).toHaveAttribute("data-menu", "main");
  await device.unlockAudio();
  await expectScreenshot(page, "menu-main-manual", PREFIX);
});

test("D3-OPT-037 D3-SCR-069 D3-SCR-070 monitor-d3-menu-others baseline: Others with five and four buttons, Brightness 8 and Key Volume 2 as fields (Brightness focused), Previous Menu and Exit in the footer", async ({
  page,
  serverControl,
}) => {
  const device = await runTo(page, serverControl, "factory", "Monitor");
  await device.pressKey("Menu");
  await device.turnKnob(3);
  await device.pressKnob();
  await device.turnKnob(7);
  await expect(device.panelItem("brightness")).toHaveAttribute("data-focused", "true");
  await device.unlockAudio();
  await expectScreenshot(page, "menu-others", PREFIX);
});

test("D3-OPT-036 monitor-d3-menu-review baseline: Review with one column of three buttons, the focus on Review Events >>, Previous Menu and Exit", async ({
  page,
  serverControl,
}) => {
  const device = await runTo(page, serverControl, "factory", "Monitor");
  await device.pressKey("Menu");
  await device.turnKnob(4);
  await device.pressKnob();
  await expect(device.panel()).toHaveAttribute("data-menu", "review");
  await device.unlockAudio();
  await expectScreenshot(page, "menu-review", PREFIX);
});

test("D3-EVT-003 D3-SCR-068 OQ-2417 monitor-d3-menu-mark-event baseline: Mark Event with six buttons in the left column at pitch 24 and Exit alone, the focus on A Generic", async ({
  page,
  serverControl,
}) => {
  const device = await runTo(page, serverControl, "factory", "Monitor");
  await device.pressKey("Event");
  await expect(device.panel()).toHaveAttribute("data-menu", "markEvent");
  await device.unlockAudio();
  await expectScreenshot(page, "menu-mark-event", PREFIX);
});

test("D3-EVT-004 D3-EVT-008 monitor-d3-prompt-mark baseline: the prompt area shows Generic 12:00:06 after the mark, the menu closed and the cursor back", async ({
  page,
  serverControl,
}) => {
  const device = await runTo(page, serverControl, "factory", "Monitor");
  await device.pressKey("Event");
  await device.pressKnob();
  await expect(device.prompt()).toHaveText("Generic 12:00:06");
  await device.unlockAudio();
  await expectScreenshot(page, "prompt-mark", PREFIX);
});

test("D3-OPT-001 D3-OPT-012 monitor-d3-prompt-notice baseline: the prompt area shows Not Implemented after a press on Freeze, in the prompt style, no box and no symbol", async ({
  page,
  serverControl,
}) => {
  const device = await runTo(page, serverControl, "factory", "Monitor");
  await device.pressKey("Soft key 1");
  await expect(device.prompt()).toHaveText("Not Implemented");
  await device.unlockAudio();
  await expectScreenshot(page, "prompt-notice", PREFIX);
});

test("D3-PWR-073 D3-SCR-080 OQ-2418 monitor-d3-dialog-password baseline: with aed-training the knob to Manual Defib asks Enter Password: two digits entered, the field, the keys 0..9, DEL, OK and Cancel, the focus on 2, the soft keys blank", async ({
  page,
  serverControl,
}) => {
  const { device } = await openD3WithInstructor(page, serverControl, "aed-training");
  await device.turnTo("Monitor");
  await advanceInSteps(device, serverControl, CAPTURE_MS, STEP_MS);
  await device.turnTo("Manual Defib");
  await device.turnKnob(1);
  await device.pressKnob();
  await device.turnKnob(1);
  await device.pressKnob();
  await expect(device.passwordStars()).toHaveText("**");
  await device.unlockAudio();
  await expectScreenshot(page, "dialog-password", PREFIX);
});

test("D3-SCR-078 D3-SCR-085 monitor-d3-main-high-contrast baseline: Monitor mode after High Contrast, the main screen in the high-contrast column with the cursor on the category", async ({
  page,
  serverControl,
}) => {
  const device = await runTo(page, serverControl, "factory", "Monitor");
  await toggleHighContrast(device, serverControl);
  await expect(device.screen()).toHaveAttribute("data-palette", "highContrast");
  await device.unlockAudio();
  await expectScreenshot(page, "main-high-contrast", PREFIX);
});

test("D3-SCR-078 D3-SCR-085 monitor-d3-manual-aux-high-contrast baseline: the als-training profile in Manual Defib mode in high contrast, the therapy window, the CO2 auxiliary row and the cursor on the ECG1 lead slot", async ({
  page,
  serverControl,
}) => {
  const device = await runTo(page, serverControl, "als-training", "Manual Defib");
  await toggleHighContrast(device, serverControl);
  await expect(device.screen()).toHaveAttribute("data-palette", "highContrast");
  await device.unlockAudio();
  await expectScreenshot(page, "manual-aux-high-contrast", PREFIX);
});

test("D3-SCR-087 D3-OPT-046 monitor-d3-menu-high-contrast baseline: Main Menu over the high-contrast main screen keeps its own colours and the item reads Full Color", async ({
  page,
  serverControl,
}) => {
  const device = await runTo(page, serverControl, "factory", "Monitor");
  await toggleHighContrast(device, serverControl);
  await device.pressKey("Menu");
  await expect(device.panelItem("palette")).toContainText("Full Color");
  await device.unlockAudio();
  await expectScreenshot(page, "menu-high-contrast", PREFIX);
});

test("D3-SCR-079 D3-OPT-038 monitor-d3-brightness-1 baseline: Brightness 1 set in Others, the black overlay of opacity 0.45 over the whole surface and the open panel", async ({
  page,
  serverControl,
}) => {
  const device = await runTo(page, serverControl, "factory", "Monitor");
  await device.pressKey("Menu");
  await device.turnKnob(3);
  await device.pressKnob();
  await device.turnKnob(7);
  await device.pressKnob();
  await device.turnKnob(-7);
  await device.pressKnob();
  await expect(device.brightnessOverlay()).toHaveAttribute("data-level", "1");
  await device.unlockAudio();
  await expectScreenshot(page, "brightness-1", PREFIX);
});
