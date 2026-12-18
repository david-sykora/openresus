import { PAGE_START_MS, STAGE_VIEWPORT } from "./monitor-b8.page.js";
import { pauseClockAtStart } from "./page-clock.js";

import type { StagePoint } from "./monitor-b8.page.js";
import type { Locator, Page } from "@playwright/test";

/** What the element under a point of the page is: its tag name and whether a button contains it. */
export interface ElementAtPoint {
  readonly tag: string;
  readonly insideButton: boolean;
}

/** The period of the frame callbacks of the page clock in ticks (one display frame). */
const FRAME_PERIOD_TICKS = 16;

/** A document that carries the page clock and starts no application. */
const BLANK_DOCUMENT = "data:text/html,<title>clock</title>";

/**
 * A layer of its own for the overlay of the front face, which is as large as the art. In the layer of
 * the art the anti-aliased corner pixels of the screen housing were drawn one of two ways from one page
 * load to the next (1 to 3 levels). The rule is only for the screenshots: in the device it would keep
 * the raster scale of the layer when the stage scale changes and soften the knob and the keys.
 */
const STABLE_LAYER_STYLE = '[data-testid="front-overlay"] { will-change: transform; }';

/**
 * The time of day of a page at the start: half a second after noon in UTC, as the session clock of a
 * built-in profile stands half a second after a whole second when the device joins. The date and time
 * then change half a second after the runtime of a device that is switched on at once.
 */
const DEVICE_START_MS = PAGE_START_MS + 500;

/** The ticks a page starts with when nothing delays the load; the wall time keeps this distance from the ticks. */
const NOMINAL_START_TICKS = FRAME_PERIOD_TICKS;

/**
 * Page object of a MonitorD3 on its device page `/d/<CODE>/monitor-d3`. The page clock is paused, so
 * a screenshot of the device does not depend on the time it was taken at.
 */
export class MonitorD3Page {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /**
   * Opens the device page of a session, with the built-in setup profile `profileId` when given. The
   * page starts at the time of day `startMs`, in milliseconds since the epoch.
   */
  public async open(
    sessionCode: string,
    profileId?: string,
    startMs = DEVICE_START_MS,
  ): Promise<void> {
    await this.page.setViewportSize(STAGE_VIEWPORT);
    await pauseClockAtStart(this.page, PAGE_START_MS);
    await this.alignFrameGrid(startMs);
    const query = profileId === undefined ? "" : `?profile=${encodeURIComponent(profileId)}`;
    await this.page.goto(`/d/${sessionCode}/monitor-d3${query}`);
    await this.screen().waitFor();
    await this.page.evaluate(async (): Promise<void> => {
      await document.fonts.ready;
    });
    await this.page.addStyleTag({ content: STABLE_LAYER_STYLE });
  }

  /**
   * Fixes the phase of the display frames against the wall time of the page clock. When a page
   * loads, Playwright replays the clock with the real time that passed between its calls, so the
   * ticks of the page start at 1 to 3 ms (more under load) while its wall time is exactly
   * `PAGE_START_MS + 100`. The frame callbacks fire on the ticks (every 16th), so the same test
   * drew its sweeps at a time that differed from run to run (testing.md "Order independence"). The
   * ticks go on to the next multiple of {@link FRAME_PERIOD_TICKS} (one frame, drawn at once) and
   * the wall time is set to a fixed distance from the ticks, {@link NOMINAL_START_TICKS} at `startMs`: from
   * then on a frame is at the same wall time whatever the real time at the load was, and the date
   * and time of the screen change at the same time in every run (D3-SCR-023).
   */
  private async alignFrameGrid(startMs: number): Promise<void> {
    await this.page.goto(BLANK_DOCUMENT);
    const ticks = await this.page.evaluate((): number => performance.now());
    const target = FRAME_PERIOD_TICKS * Math.ceil((ticks + 1) / FRAME_PERIOD_TICKS);
    await this.page.clock.runFor(target - ticks);
    await this.page.clock.setSystemTime(startMs - NOMINAL_START_TICKS + target);
  }

  /** The scene of the device on the stage. */
  public view(): Locator {
    return this.page.getByTestId("monitor-d3");
  }

  /** The device art. */
  public art(): Locator {
    return this.view().getByRole("img", { name: "Front face of MonitorD3" });
  }

  /** The 800 x 480 screen; `data-powered` says whether the machine is switched on. */
  public screen(): Locator {
    return this.page.getByTestId("monitor-d3-screen");
  }

  /** The power state the screen reports: `off`, `noPower`, `starting`, `on` or `shuttingDown`. */
  public powerState(): Locator {
    return this.screen();
  }

  /** The splash (D3-PWR-011). */
  public splash(): Locator {
    return this.screen().getByTestId("splash-screen");
  }

  /** The switch-off countdown screen (D3-PWR-020). */
  public countdown(): Locator {
    return this.screen().getByTestId("countdown-screen");
  }

  /** The count `<n> s` of the switch-off countdown. */
  public countdownCount(): Locator {
    return this.screen().getByTestId("shutdown-count");
  }

  /** The closing screen (D3-PWR-023). */
  public closing(): Locator {
    return this.screen().getByTestId("closing-screen");
  }

  /** The main screen: the vector layer of the top row, the rows, the blocks, the window and the bottom row (D3-SCR-006). */
  public mainScreen(): Locator {
    return this.screen().getByTestId("main-screen");
  }

  /** A part of the main screen by its test id: `row-wave1`, `block-ecgBlock`, `therapy-window`, `pacer-window`, `top-row`, `bottom-row`. */
  public part(testId: string): Locator {
    return this.screen().getByTestId(testId);
  }

  /** The runtime `mm:ss` of the bottom row (D3-SCR-051). */
  public runtime(): Locator {
    return this.screen().getByTestId("runtime");
  }

  /** The date and time of the top row (D3-SCR-023). */
  public dateTime(): Locator {
    return this.screen().getByTestId("date-time");
  }

  /** A label of the first ECG row: `lead-label`, `gain-label`, `filter-label` or `notch-label` (D3-SCR-031). */
  public ecgLabel(testId: string): Locator {
    return this.part("row-wave1").getByTestId(testId);
  }

  /** The HR of the ECG block; absent while the block shows the three bars (D3-ECG-040, D3-ECG-043). */
  public heartRate(): Locator {
    return this.part("block-ecgBlock").getByTestId("block-value");
  }

  /** One limit of a parameter block (`ecgBlock`, `spo2Block`, ...): the upper or the lower alarm limit (D3-SCR-040). */
  public blockLimit(block: string, which: "high" | "low"): Locator {
    return this.part(`block-${block}`).getByTestId(`limit-${which}`);
  }

  /** The three no-value bars of the ECG block (D3-SCR-042). */
  public heartRateBars(): Locator {
    return this.part("block-ecgBlock").getByTestId("no-value-bar");
  }

  /** The main value of a parameter block (`spo2Block`, `prBlock`, `co2Block`); absent while the block shows the three bars (D3-SPO-001, D3-CO2-001). */
  public blockValue(block: string): Locator {
    return this.part(`block-${block}`).getByTestId("block-value");
  }

  /** A part of the NIBP block by its id: `nibp-mode`, `nibp-sysdia`, `nibp-mean`, `nibp-time`, `nibp-prompt`, `nibp-cuff-label` or `nibp-cuff-value` (D3-NBP-001 to D3-NBP-005). */
  public nibp(id: string): Locator {
    return this.part("block-nibpBlock").getByTestId(id);
  }

  /** The no-value bars of the NIBP block: three for each of the systolic, the diastolic and the mean (D3-NBP-002). */
  public nibpBars(): Locator {
    return this.part("block-nibpBlock").getByTestId("nibp-no-value-bar");
  }

  /** The values of the `awRR` and `Fi` lines of the CO2 block, top to bottom (D3-CO2-001). */
  public co2SecondaryValues(): Locator {
    return this.part("block-co2Block").getByTestId("secondary-value");
  }

  /** The filled part of the perfusion bar of the SpO2 block; absent while the bar is empty (D3-SPO-011). */
  public perfusionFill(): Locator {
    return this.part("block-spo2Block").getByTestId("perfusion-bar-fill");
  }

  /** The soft-key label of a slot, 1 to 3. */
  public softLabel(slot: number): Locator {
    return this.screen().getByTestId(`soft-slot-${String(slot)}`);
  }

  /** The prompt area text of the bottom row (D3-SCR-052): the notice, a marked event or a prompt. */
  public prompt(): Locator {
    return this.screen().getByTestId("prompt");
  }

  /** The open menu panel; `data-menu` is the id of its menu (D3-SCR-067). */
  public panel(): Locator {
    return this.screen().getByTestId("menu-panel");
  }

  /** A control of the open panel by its id (`alarmSetup`, `others`, `brightness`, `exit`); `data-focused` says whether it has the focus. */
  public panelItem(id: string): Locator {
    return this.screen().getByTestId(`menu-item-${id}`);
  }

  /** The open dialog (D3-SCR-080); `data-password` says whether it is the password dialog. */
  public dialog(): Locator {
    return this.screen().getByTestId("dialog");
  }

  /** The digits of the password field, one `*` each (D3-PWR-073). */
  public passwordStars(): Locator {
    return this.screen().getByTestId("password-stars");
  }

  /** The main-screen cursor (D3-SCR-059); `data-cursor` names its element and `data-editing` whether it is in edit. */
  public cursor(): Locator {
    return this.screen().getByTestId("cursor");
  }

  /** The brightness overlay; `data-level` is the level in force (D3-SCR-079). */
  public brightnessOverlay(): Locator {
    return this.screen().getByTestId("brightness-overlay");
  }

  /** Gives the stage itself the focus, so that the arrow keys, Enter and Space are the navigation knob (D3-CTL-052). */
  public async focusStage(): Promise<void> {
    await this.view().focus();
  }

  /** Turns the navigation knob by detents with the arrow keys: positive is clockwise (Arrow Down), negative counter-clockwise. */
  public async turnKnob(detents: number): Promise<void> {
    await this.focusStage();
    for (let count = 0; count < Math.abs(detents); count += 1) {
      await this.page.keyboard.press(detents > 0 ? "ArrowDown" : "ArrowUp");
    }
  }

  /** Presses the navigation knob with Enter. */
  public async pressKnob(): Promise<void> {
    await this.focusStage();
    await this.page.keyboard.press("Enter");
  }

  /** A click on the hotspot of a key or soft key, by its accessible name: the press and the release. */
  public async pressKey(name: string): Promise<void> {
    await this.control(name).click();
  }

  /** Presses a key and keeps it held: the pointer goes down on its hotspot and stays down until {@link releaseKey} (D3-CTL-020, D3-SYN-013). */
  public async holdKey(name: string): Promise<void> {
    await this.control(name).hover();
    await this.page.mouse.down();
  }

  /** Releases the key that {@link holdKey} holds. */
  public async releaseKey(): Promise<void> {
    await this.page.mouse.up();
  }

  /** The mode knob cap; `data-position` and `data-angle` say where the knob stands (D3-CTL-006). */
  public knobCap(): Locator {
    return this.view().getByTestId("mode-knob-cap");
  }

  /** One lit part of the front face by its element id (`alarmLamp`, `ledAc`, `ledBattery`, `ledService`, `ledOk`); `data-lit` says whether it is lit. */
  public lamp(id: string): Locator {
    return this.view().locator(`[data-led-id="${id}"]`);
  }

  /** The group of a key of the key row or the Shock key, with `data-backlit` or `data-lit`. */
  public keyLight(id: string): Locator {
    return this.view().locator(`[data-key-id="${id}"]`);
  }

  /** Moves the page clock forward and runs everything that is due. */
  public async advance(ms: number): Promise<void> {
    await this.page.clock.runFor(ms);
  }

  /** Clicks a mode position label (`Monitor`, `Manual Defib`, `Off`, `Pacer`, `AED`). */
  public async turnTo(label: string): Promise<void> {
    await this.control(label).click();
  }

  /** The sub-stage that places the screen into the glass. */
  public subStage(): Locator {
    return this.view().getByTestId("sub-stage");
  }

  /** Every control hotspot of the device (D3-CTL-014). */
  public controls(): Locator {
    return this.view().getByRole("button");
  }

  /** The hotspot of one control by its accessible name, for example `Charge`. */
  public control(name: string): Locator {
    return this.view().getByRole("button", { name, exact: true });
  }

  /** The accessible names of all the hotspots, in the order of the page. */
  public async controlNames(): Promise<readonly (string | null)[]> {
    return this.controls().evaluateAll((buttons): (string | null)[] =>
      buttons.map((button) => button.getAttribute("aria-label")),
    );
  }

  /** Unlocks the audio with a click that touches no control, so the hint above the device is gone. */
  public async unlockAudio(): Promise<void> {
    await this.page.mouse.click(4, 4);
  }

  /** The element under a point of the viewport of the page (see `StagePoint` of the MonitorB8 page). */
  public async elementAt(point: StagePoint): Promise<ElementAtPoint> {
    return this.page.evaluate(({ x, y }): ElementAtPoint => {
      const element = document.elementFromPoint(x, y);
      const button = element?.closest("button") ?? null;
      return { tag: element?.tagName ?? "", insideButton: button !== null };
    }, point);
  }

  /** A click at a point of the viewport of the page (see `StagePoint` of the MonitorB8 page). */
  public async clickAt(point: StagePoint): Promise<void> {
    await this.page.mouse.click(point.x, point.y);
  }
}
