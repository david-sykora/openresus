import { expect } from "@playwright/test";

import { pauseClockAtStart } from "./page-clock.js";

import type { Locator, Page } from "@playwright/test";

/** Viewport of the device journeys and the screenshot tests: the viewport in which the stage has scale 1 (ADR 0026). */
export const STAGE_VIEWPORT = { width: 1920, height: 1080 } as const;

/**
 * Wall clock time of the page when the device page opens (a Thursday, 12:00:00 UTC). The page clock
 * is installed at this time and then only moves when a test advances it (TE-03).
 */
export const PAGE_START_MS = Date.UTC(2026, 0, 1, 12, 0, 0);

/** The logical size of the screen (B8-SCR-001), for the mapping of a touch. */
const SCREEN_WIDTH_PX = 1280;
const SCREEN_HEIGHT_PX = 1024;

/** A corner of the page that no control covers; a click there is only a user gesture. */
const GESTURE_POINT = { x: 4, y: 4 } as const;

/** The box of an element on the page in px, as Playwright reads it. */
interface ElementBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Whether two reads of a box are the same element place. */
function sameBox(previous: ElementBox | undefined, next: ElementBox): boolean {
  return (
    previous?.x === next.x &&
    previous.y === next.y &&
    previous.width === next.width &&
    previous.height === next.height
  );
}

/**
 * A point in px of the `STAGE_VIEWPORT`, in which the stage has scale 1 and is centred: the left edge
 * of the stage is at x = (1920 - stage width) / 2 (ADR 0026), so a point of the stage is shifted by it.
 */
export interface StagePoint {
  readonly x: number;
  readonly y: number;
}

/**
 * Page object of a MonitorB8 on its device page `/d/<CODE>/monitor-b8`. The page clock is paused, so
 * a screenshot of the device does not depend on the time it was taken at.
 */
export class MonitorB8Page {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /** Opens the device page of a session, with the built-in setup profile `profileId` when given. */
  public async open(sessionCode: string, profileId?: string): Promise<void> {
    await this.page.setViewportSize(STAGE_VIEWPORT);
    await pauseClockAtStart(this.page, PAGE_START_MS);
    const query = profileId === undefined ? "" : `?profile=${encodeURIComponent(profileId)}`;
    await this.page.goto(`/d/${sessionCode}/monitor-b8${query}`);
    await this.screen().waitFor();
    await this.page.evaluate(async (): Promise<void> => {
      await document.fonts.ready;
    });
  }

  /** The scene of the device on the stage. */
  public view(): Locator {
    return this.page.getByTestId("monitor-b8");
  }

  /** The device art. */
  public art(): Locator {
    return this.view().getByRole("img", { name: "Display unit of MonitorB8" });
  }

  /** The 1280 x 1024 screen; `data-powered` says whether the machine is `on`. */
  public screen(): Locator {
    return this.page.getByTestId("monitor-b8-screen");
  }

  /** The normal screen: the vector layer with the alarm area, the information area, the labels and the windows (B8-SCR-006). */
  public mainScreen(): Locator {
    return this.screen().getByTestId("main-screen");
  }

  /** The boxes of the alarm area that show a message (B8-SCR-015). */
  public messageBoxes(): Locator {
    return this.mainScreen().getByTestId("message-box");
  }

  /** The ids of the alarms and messages the boxes of the alarm area show, left to right (B8-ALM-080, B8-ALM-081). */
  public async messageIds(): Promise<readonly string[]> {
    return this.messageBoxes().evaluateAll((boxes): string[] =>
      boxes.map((box) => box.getAttribute("data-message") ?? ""),
    );
  }

  /** The icon of the audio state in the icon slot (B8-SCR-019); `data-icon` is `paused` or `off`, absent without one. */
  public audioIcon(): Locator {
    return this.mainScreen().getByTestId("audio-icon");
  }

  /** The countdown `m:ss` of an audio pause under the icon (B8-ALM-131). */
  public audioCountdown(): Locator {
    return this.mainScreen().getByTestId("audio-countdown");
  }

  /** The name of the group of an audio-off selection under the icon (B8-ALM-089). */
  public audioOffGroup(): Locator {
    return this.mainScreen().getByTestId("audio-off-group");
  }

  /** The filled boxes of the numerics of a window while they are in the box phase of their alarm (B8-ALM-090); none in the normal phase. */
  public windowAlarmFill(id: string): Locator {
    return this.window(id).locator("[data-testid$='-alarm-fill']");
  }

  /** The time of the time box with its colon, `data-colon` says whether the colon shows (B8-SCR-023, B8-SCR-024). */
  public timeText(): Locator {
    return this.mainScreen().getByTestId("time-text");
  }

  /** The patient box; `data-focused` says whether it has the focus outline (B8-SCR-021, B8-SCR-026). */
  public patientBox(): Locator {
    return this.mainScreen().getByTestId("patient-box");
  }

  /** The time box; `data-focused` says whether it has the focus outline (B8-SCR-021, B8-SCR-026). */
  public timeBox(): Locator {
    return this.mainScreen().getByTestId("time-box");
  }

  /** A line of the patient box, 1 to 4 (B8-SCR-022). */
  public patientLine(number: number): Locator {
    return this.mainScreen().getByTestId(`patient-line-${String(number)}`);
  }

  /** A parameter window by its id: `hr`, `spo2`, `co2`, `temp` or `nibp`. */
  public window(id: string): Locator {
    return this.mainScreen().getByTestId(`window-${id}`);
  }

  /** The canvases of the four waveform fields (B8-SCR-004). */
  public sweepCanvases(): Locator {
    return this.screen().getByTestId("sweep-canvas");
  }

  /**
   * The number of pixels drawn on one of the four sweep canvases, 0 to 3 top to bottom (B8-SCR-004): a
   * sweep that shows a waveform, also a flat line, has ink; a canvas nothing was drawn on has none.
   */
  public async sweepInk(index: number): Promise<number> {
    return this.sweepCanvases()
      .nth(index)
      .evaluate((canvas): number => {
        if (!(canvas instanceof HTMLCanvasElement)) {
          return 0;
        }
        const context = canvas.getContext("2d");
        if (context === null) {
          return 0;
        }
        const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
        let ink = 0;
        for (const [offset, value] of data.entries()) {
          // Every fourth byte is the alpha of a pixel; the others are its colour.
          if (offset % 4 === 3 && value > 0) {
            ink += 1;
          }
        }
        return ink;
      });
  }

  /** The focus outline that stands on a box or window (B8-SCR-079). */
  public focusOutlines(): Locator {
    return this.mainScreen().getByTestId("focus-outline");
  }

  /** The menu panel; `data-menu` is the id of the open menu and `data-mode` its UI state (B8-SCR-052). */
  public panel(): Locator {
    return this.mainScreen().getByTestId("menu-panel");
  }

  /** The title of the open menu (B8-SCR-068). */
  public panelTitle(): Locator {
    return this.panel().getByTestId("panel-title");
  }

  /** The tabs of the open menu, both rows; `data-selected` and `data-focused` say their state (B8-SCR-069, B8-SCR-070). */
  public panelTabs(): Locator {
    return this.panel().getByTestId("panel-tab");
  }

  /** A tab of the open menu by its id (`alarmLimits`, `hrPrAlarms`, ...); `data-selected` says whether it is the selected one (B8-SCR-069). */
  public panelTab(id: string): Locator {
    return this.panel().locator(`[data-testid="panel-tab"][data-id="${id}"]`);
  }

  /** The rows of the open drop-down list (B8-SCR-086), top to bottom; `data-selected` marks the highlighted one. */
  public listRows(): Locator {
    return this.panel().getByTestId("list-row");
  }

  /** A control of the open menu by its id; `data-enabled` and `data-focused` say its state (B8-SCR-071). */
  public panelControl(id: string): Locator {
    return this.panel().locator(`[data-testid="panel-control"][data-id="${id}"]`);
  }

  /** The exit key of the open menu (`Close` or `Previous Menu`, B8-SCR-076). */
  public panelExit(): Locator {
    return this.panel().getByTestId("panel-exit");
  }

  /** The 12-lead view over the full screen width from y 108 to 856 (B8-L12-005); `data-phase` is its state. */
  public twelveLeadView(): Locator {
    return this.screen().getByTestId("twelve-lead-view");
  }

  /** The message field of the 12-lead view (B8-L12-012); absent while no message shows. */
  public twelveLeadMessage(): Locator {
    return this.twelveLeadView().getByTestId("twelve-lead-message");
  }

  /** A key of the 12-lead view by its id (`now`, `settings`, `savedReports`, ...); `data-enabled` and `data-focused` say its state. */
  public twelveLeadKey(id: string): Locator {
    return this.twelveLeadView().locator(`[data-testid="panel-control"][data-id="${id}"]`);
  }

  /** The rows of `Saved Reports` (B8-L12-023). */
  public savedReportRows(): Locator {
    return this.twelveLeadView().getByTestId("saved-row");
  }

  /** A key of the main menu bar by its id (`home`, `monitorSetup`, ...); `data-focused` says whether it has the outline. */
  public menuKey(id: string): Locator {
    return this.mainScreen().locator(`[data-testid="menu-key"][data-key="${id}"]`);
  }

  /** The sub-stage that places the screen into the glass. */
  public subStage(): Locator {
    return this.view().getByTestId("sub-stage");
  }

  /** The lamp over one of the four indicators (`power_led`, `mains_led`, `alarm_light_left`, `alarm_light_right`); `data-lit` says whether it is lit. */
  public lamp(id: string): Locator {
    return this.view().locator(`[data-led-id="${id}"]`);
  }

  /** The welcome screen with its texts and progress bar (B8-PWR-011, B8-PWR-012). */
  public welcome(): Locator {
    return this.screen().getByTestId("welcome-screen");
  }

  /** The filled part of the progress bar of the welcome screen. */
  public welcomeFill(): Locator {
    return this.screen().getByTestId("welcome-bar-fill");
  }

  /** The `Powering Down` window (B8-PWR-021). */
  public poweringDownWindow(): Locator {
    return this.screen().getByTestId("powering-down-window");
  }

  /** The hotspot of the rotary knob. */
  public knob(): Locator {
    return this.view().getByRole("button", { name: "Rotary knob" });
  }

  /** Moves the page clock forward and runs everything that is due. */
  public async advance(ms: number): Promise<void> {
    await this.page.clock.runFor(ms);
  }

  /**
   * Moves the page clock forward in one jump: every timer that is due runs once and no frame runs in
   * between, so a long wait costs no frames of the sweeps.
   */
  public async jump(ms: number): Promise<void> {
    await this.page.clock.fastForward(ms);
  }

  /** The hotspot of the on/standby button. */
  public powerButton(): Locator {
    return this.view().getByRole("button", { name: "On/standby button" });
  }

  /** Presses the on/standby button with a click on its hotspot. */
  public async pressPower(): Promise<void> {
    await this.powerButton().click();
  }

  /** Unlocks the audio with a click that touches no control, so the hint above the device is gone. */
  public async unlockAudio(): Promise<void> {
    await this.page.mouse.click(GESTURE_POINT.x, GESTURE_POINT.y);
  }

  /**
   * A touch at a point of the 1280 x 1024 screen in logical px: the click lands where the sub-stage
   * puts that point (B8-CTL-020).
   */
  public async touchScreenAt(point: StagePoint): Promise<void> {
    const box = await this.screen().boundingBox();
    if (box === null) {
      throw new Error("The screen of the device is not on the page");
    }
    await this.page.mouse.click(
      box.x + (point.x / SCREEN_WIDTH_PX) * box.width,
      box.y + (point.y / SCREEN_HEIGHT_PX) * box.height,
    );
  }

  /**
   * A touch on the middle of an element of the screen, for example a control of the open menu. It
   * waits until the element is attached and its box is the same in two reads one after the other:
   * the screen redraws an element when its state changes (a key whose label changes, a window that
   * reports a new value), so a box read once can belong to an element that is gone at the click.
   */
  public async touchElement(element: Locator): Promise<void> {
    const box = await this.stableBox(element);
    await this.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  }

  /** The box of an element once two reads in a row agree; the poll ends with the timeout of `expect.poll` (5 s), never with a fixed wait. */
  private async stableBox(element: Locator): Promise<ElementBox> {
    let previous: ElementBox | undefined;
    let settled: ElementBox | undefined;
    await expect
      .poll(
        async (): Promise<boolean> => {
          const read = await element.boundingBox();
          settled = read !== null && sameBox(previous, read) ? read : undefined;
          previous = read ?? undefined;
          return settled !== undefined;
        },
        { message: "The element is not on the page with a stable box" },
      )
      .toBe(true);
    if (settled === undefined) {
      throw new Error("The element has no stable box");
    }
    return settled;
  }

  /** Gives the stage the keyboard focus, so that the arrow keys, Enter and Escape reach the device (B8-CTL-032). */
  public async focusStage(): Promise<void> {
    await this.view().focus();
  }

  /** A click at a point of the viewport of the page (see `StagePoint`). */
  public async clickAt(point: StagePoint): Promise<void> {
    await this.page.mouse.click(point.x, point.y);
  }
}
