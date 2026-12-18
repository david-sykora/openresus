import { pauseClockAtStart } from "./page-clock.js";

import type { Locator, Page } from "@playwright/test";

/** Viewport of the device journeys and the screenshot tests: the viewport in which the stage has scale 1 (ADR 0026). */
export const STAGE_VIEWPORT = { width: 1920, height: 1080 } as const;

/**
 * Wall clock time of the page when the device page opens (a Thursday, 12:00:00
 * UTC). The page clock is installed at this time and then only moves when a
 * test advances it, so every time on the screen is reproducible (TE-03).
 */
export const PAGE_START_MS = Date.UTC(2026, 0, 1, 12, 0, 0);

/** Time from ON to the home screen in page milliseconds (L15-PWR-011). */
export const BOOT_MS = 8_000;

/** The names of the controls and the dial as the English catalogue states them. */
export type ControlName =
  | "ON"
  | "LEAD"
  | "SIZE"
  | "OPTIONS"
  | "EVENT"
  | "EVENT SUMMARY"
  | "TRANSMIT"
  | "PRINT"
  | "HOME SCREEN"
  | "Display mode"
  | "Speed Dial"
  | "CHARGE"
  | "SHOCK"
  | "ANALYZE"
  | "CPR"
  | "SYNC"
  | "PACER"
  | "RATE up"
  | "RATE down"
  | "CURRENT up"
  | "CURRENT down"
  | "PAUSE"
  | "NIBP"
  | "ENERGY SELECT up"
  | "ENERGY SELECT down"
  | "12-LEAD";

/** Text of the hint above the device until a first click unlocks the audio. */
const AUDIO_HINT = "Click anywhere to enable sound";

/** A corner of the page that no control covers; a click there is only a user gesture. */
const GESTURE_POINT = { x: 4, y: 4 } as const;

/** The screens of the boot sequence and the home screen that the page object tells apart. */
export type ScreenName = "off" | "white" | "splash" | "headers" | "home";

function frameTestId(name: ScreenName): string {
  switch (name) {
    case "off":
      return "off-frame";
    case "white":
      return "white-frame";
    case "splash":
      return "splash";
    case "headers":
      return "header-frame";
    case "home":
      return "home-screen";
  }
}

/**
 * Page object of a MonitorL15 on its device page `/d/<CODE>/monitor-l15`. The
 * page clock is paused: nothing on the device moves unless `advance` moves
 * it, so waits are waits for states, never sleeps (TE-03).
 */
export class MonitorL15Page {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /**
   * Opens the device page of a session at 1920x1080 with the page clock paused
   * at {@link PAGE_START_MS} plus 100 ms, and waits until the device joined and
   * shows its (switched off) screen. The clock is paused before the join, so
   * the offset to session time is the same in every run. With `profileId` the
   * device runs that setup profile (the developer query parameter `profile`,
   * OQ-276) instead of the factory profile.
   */
  public async open(sessionCode: string, profileId?: string): Promise<void> {
    await this.page.setViewportSize(STAGE_VIEWPORT);
    await pauseClockAtStart(this.page, PAGE_START_MS);
    const query = profileId === undefined ? "" : `?profile=${encodeURIComponent(profileId)}`;
    await this.page.goto(`/d/${sessionCode}/monitor-l15${query}`);
    await this.screen().waitFor();
    await this.page.evaluate(async (): Promise<void> => {
      await document.fonts.ready;
    });
  }

  /** The message that replaces the device when the page cannot show it (a refused join or a removal). */
  public failureMessage(): Locator {
    return this.page.getByRole("alert");
  }

  /** The 640 x 480 screen. */
  public screen(): Locator {
    return this.page.getByTestId("screen");
  }

  /** One screen of the boot sequence or the home screen, as a locator that is visible while it shows. */
  public screenFrame(name: ScreenName): Locator {
    return this.page.getByTestId(frameTestId(name));
  }

  /** The sound hint outside the device. */
  public audioHint(): Locator {
    return this.page.getByText(AUDIO_HINT);
  }

  /** The hotspot or the dial with this name. */
  public control(name: ControlName): Locator {
    return this.page.getByRole("button", { name, exact: true });
  }

  /** A lamp of the front panel by its LED ID (`on`, `cpr`, `service`). */
  public led(id: string): Locator {
    return this.page.locator(`[data-led-id="${id}"]`);
  }

  /** The vital area of the home screen (`hr`, `spo2`, `co2`). */
  public area(id: string): Locator {
    return this.screen().getByTestId(`area-${id}`);
  }

  /** The lead and size label under the tiles, for example `II x1.0`; not drawn while the `Lead` or `Size` menu is open. */
  public leadLabel(): Locator {
    return this.screen().getByText(/^\S+ x\d\.\d+$/);
  }

  /** The `Lead` or `Size` menu: a column of entries with a title. */
  public listMenu(): Locator {
    return this.screen().getByTestId("list-menu");
  }

  /** The highlighted entry of the open `Lead` or `Size` menu. */
  public listMenuCurrent(): Locator {
    return this.screen().getByTestId("list-menu-current");
  }

  /** The panel of an open menu or dialog (an area menu, the channel dialog, a therapy panel or the `Not Implemented` panel of a menu without rows). */
  public menuPanel(): Locator {
    return this.screen().getByTestId("menu-panel");
  }

  /** The 12-lead age or sex prompt (SC-150, SC-151): the menu panel with the value strip; present while it shows or fades. */
  public twelveLeadPrompt(): Locator {
    return this.screen().getByTestId("twelve-lead-prompt");
  }

  /** The navy value cell of the 12-lead prompt: its text is `---`, the age or the sex. */
  public twelveLeadPromptValue(): Locator {
    return this.twelveLeadPrompt().getByTestId("prompt-value");
  }

  /** The drop-down over the value column of an area menu or the channel dialog (L15-SCR-123). */
  public dropDown(): Locator {
    return this.screen().getByTestId("drop-down");
  }

  /** The value bar of a volume row of an area menu (L15-SCR-124). */
  public valueBar(): Locator {
    return this.screen().getByTestId("value-bar");
  }

  /** The bolt of the energy tile; drawn while the pads are on the patient and the cable is connected. */
  public energyBolt(): Locator {
    return this.screen().getByTestId("energy-bolt");
  }

  /** The shock counter at the right end of the panel title: a bolt and the number of delivered shocks. */
  public shockCounter(): Locator {
    return this.screen().getByTestId("shock-counter");
  }

  /** The pacing dialog (SC-050 to SC-052): the header with its three fields, the label and the value box. */
  public pacingPanel(): Locator {
    return this.screen().getByTestId("pacing-panel");
  }

  /** The heart symbol of the status bar; drawn only for 150 ms after a detected QRS (L15-SCR-010). */
  public heart(): Locator {
    return this.screen().getByTestId("heart");
  }

  /** The message area over the lower waveform area (up to two message rows). */
  public messageArea(): Locator {
    return this.screen().getByTestId("message-area");
  }

  /** The rate of the CO2 area: a number followed by `RR`, or dashes. */
  public co2Rate(): Locator {
    return this.screen().getByTestId("co2-rr");
  }

  /** The sweep canvases of the channels that are drawn, top to bottom. */
  public channelCanvases(): Locator {
    return this.page.getByTestId("channel-layer").getByTestId("sweep-canvas");
  }

  /** Moves the page clock forward and runs everything that is due. */
  public async advance(ms: number): Promise<void> {
    await this.page.clock.runFor(ms);
  }

  /**
   * Jumps the page clock forward in one step. Every timer that is due fires once
   * (not once per period), so only use it for a wait whose end is decided by
   * the clock, not by a chain of timers that have to run in between, such as
   * the end of the CPR countdown of the AED mode.
   */
  public async jump(ms: number): Promise<void> {
    await this.page.clock.fastForward(ms);
  }

  /** Unlocks the audio with a click that touches no control. */
  public async unlockAudio(): Promise<void> {
    await this.page.mouse.click(GESTURE_POINT.x, GESTURE_POINT.y);
  }

  /** Unlocks the audio, presses ON and lets the 8 s self-test run until the home screen shows (L15-PWR-011). */
  public async boot(): Promise<void> {
    await this.unlockAudio();
    await this.press("ON");
    await this.advance(BOOT_MS);
    await this.screenFrame("home").waitFor();
  }

  /** Presses and releases a control. */
  public async press(name: ControlName): Promise<void> {
    await this.control(name).click();
  }

  /** Presses a key by its accessible name in another language of the device than English. */
  public async pressNamed(name: string): Promise<void> {
    await this.page.getByRole("button", { name, exact: true }).click();
  }

  /** Turns the speed dial by whole detents with its keys; down is clockwise (L15-CTL-050). */
  public async turnDial(detents: number): Promise<void> {
    await this.control("Speed Dial").focus();
    const key = detents < 0 ? "ArrowUp" : "ArrowDown";
    for (let step = 0; step < Math.abs(detents); step += 1) {
      await this.page.keyboard.press(key);
    }
  }

  /** Presses the speed dial with its key (L15-CTL-052). */
  public async pressDial(): Promise<void> {
    await this.control("Speed Dial").focus();
    await this.page.keyboard.press("Enter");
  }

  /** Holds a control down for `holdMs` of page time and releases it. */
  public async hold(name: ControlName, holdMs: number): Promise<void> {
    await this.holdDown(name);
    await this.advance(holdMs);
    await this.release();
  }

  /** Puts the pointer on a control and keeps it down; {@link MonitorL15Page.release} lets go. */
  public async holdDown(name: ControlName): Promise<void> {
    await this.control(name).hover();
    await this.page.mouse.down();
  }

  /** Releases the control that {@link MonitorL15Page.holdDown} keeps down. */
  public async release(): Promise<void> {
    await this.page.mouse.up();
  }

  /**
   * Number of pixels in a channel canvas that are not transparent, read from
   * the canvas itself (its backing store at the scale of the page).
   */
  public async tracePixels(canvas: Locator): Promise<number> {
    return canvas.evaluate((element: HTMLCanvasElement): number => {
      const context = element.getContext("2d");
      if (context === null) {
        return 0;
      }
      const { data } = context.getImageData(0, 0, element.width, element.height);
      // One 32-bit value per pixel; the alpha channel is the highest byte (little endian).
      const ALPHA_SHIFT = 24;
      let count = 0;
      for (const pixel of new Uint32Array(data.buffer)) {
        if (pixel >>> ALPHA_SHIFT !== 0) {
          count += 1;
        }
      }
      return count;
    });
  }
}
