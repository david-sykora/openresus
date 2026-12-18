import { pauseClockAtStart } from "./page-clock.js";

import type { Locator, Page } from "@playwright/test";

/** Viewport of the device journeys and the screenshot tests: the viewport in which the stage has scale 1 (ADR 0026). */
export const STAGE_VIEWPORT = { width: 1920, height: 1080 } as const;

/**
 * Wall clock time of the page when the device page opens (a Thursday, 12:00:00 UTC). The page clock
 * is installed at this time and then only moves when a test advances it, so every time on the
 * screen is reproducible (TE-03).
 */
export const PAGE_START_MS = Date.UTC(2026, 0, 1, 12, 0, 0);

/** Time from the On/Off press to the complete monitoring view in page milliseconds (C3-PWR-010). */
export const BOOT_MS = 21_100;

/** Time from the Manual press at switch-on to the end of the shortened start-up in page milliseconds (C3-PWR-002, C3-PWR-010). */
export const SHORT_BOOT_MS = 17_000;

/** The time the screen of the previous mode stays while the manual panel switches in (C3-MAN-004). */
export const MANUAL_ENTRY_MS = 1_500;

/**
 * The most page time a test may spend. The web app measures the offset of the session clock again
 * once a minute (`SYNC_INTERVAL_MS`, 60 s); with the paused page clock that measurement would run
 * on a frozen clock and move the session time of the device in the middle of a test, so a test
 * stays below it.
 */
export const PAGE_TIME_BUDGET_MS = 55_000;

/** The names of the controls as the English catalogue states them. */
export type ControlName =
  | "On/Off"
  | "AED"
  | "Manual"
  | "Analyse"
  | "Charge"
  | "Shock"
  | "Jog dial"
  | "Monitor"
  | "Pacer"
  | "Browser"
  | "Back"
  | "Home"
  | "Alarm"
  | "Event"
  | "Softkey 1"
  | "Softkey 2"
  | "Softkey 3"
  | "Softkey 4"
  | "Softkey 5"
  | "Softkey 6"
  | "Softkey 7";

/** The screens of the power area that the page object tells apart (`data-screen` of the screen). */
export type ScreenName = "dark" | "splash" | "blank" | "drawing" | "home" | "shutdown";

/** Text of the hint above the device until a first click unlocks the audio. */
const AUDIO_HINT = "Click anywhere to enable sound";

/** The voice prompt files of the AED (C3-SND-011), by the name of their request. */
const VOICE_FILE = /voice-[a-z-]+[^/]*\.mp3/u;

/** A corner of the page that no control covers; a click there is only a user gesture. */
const GESTURE_POINT = { x: 4, y: 4 } as const;

/** Step of the page clock while a test waits for the clock on the screen to change, in ms. */
const SECOND_POLL_STEP_MS = 50;

/** The most steps of that wait: a second is 20 steps, so 40 steps always catch an edge. */
const SECOND_POLL_MAX_STEPS = 40;

/** Step of the page clock while a test waits for a frame with nothing blinking and no clock edge, in ms. */
const QUIET_STEP_MS = 20;

/** The most steps of that wait: 300 steps are 6 s, enough for the beat and the clock to meet (period 800 ms and 1000 ms). */
const QUIET_MAX_STEPS = 300;

/**
 * A frame is quiet when the heart symbol went out at least 140 ms and at most 440 ms ago (the next
 * beat is 800 ms after the last, so the symbol is 160 ms or more from both its edges), the time
 * block changed at least 250 ms and at most 700 ms ago (the screen reads the clock every 100 ms, so
 * the next change is 200 ms or more away) and, in the NIBP interval mode, the countdown and the
 * clock symbol of the NIBP field changed at least 150 ms and at most 850 ms ago (they change once
 * a second each, at phases of their own, so the frame is 150 ms or more from every edge).
 */
const QUIET_AFTER_HEART_MS = { min: 140, max: 440 } as const;
const QUIET_AFTER_CLOCK_MS = { min: 250, max: 700 } as const;
const QUIET_AFTER_NIBP_MS = { min: 150, max: 850 } as const;

/**
 * A counter of the therapy panel (mode clock, CPR timer) or the analysis progress bar that changes once a second is frozen at
 * least 150 ms and at most 850 ms after its last change, like the NIBP countdown; one that does not
 * change within a second of the search is not running and does not count.
 */
const QUIET_AFTER_PANEL_MS = { min: 150, max: 850 } as const;

/** The time the search watches the counters of the panel before it trusts the ones that did not change. */
const PANEL_WATCH_MS = 1_000;

/**
 * While the pacer paces, a frame is taken at least this far from every edge of `STIM`, of the large
 * lozenge, of the heart symbol and of a pace pulse (the specification asks for 120 ms; one step of
 * the search more), and the HR field did not change for {@link HR_STEADY_MS}.
 */
const PACE_MARGIN_MS = 140;
const HR_STEADY_MS = 1_000;

/** A heart symbol that did not show within this time of the search does not beat: asystole with a pacer that has not captured. */
const HEART_ABSENT_MS = 4_000;

/**
 * With the pacer on the screen the search gets this many more steps (4 s) to learn the periods of
 * the markers, which it needs to place the frame away from their next edges.
 */
const PACE_LEARN_STEPS = 200;

/** A blinker that never changed within this time of the search is steady, like `STIM` while the DEMAND pacer is inhibited (C3-PAC-042). */
const STEADY_AFTER_MS = 2_000;

/** Time after an edge of the clock on the screen at which a baseline is taken: 400 ms or more from both edges. */
const SECOND_FREEZE_AFTER_MS = 500;

/**
 * The quiet-frame search of the diagnostic ECG: a frame is quiet when the time block did not change
 * just now and will not soon, the HR value did not change for a second, and every change of the QRS
 * triangles seen so far (a triangle appears when the screen reads the clock after its QRS and is
 * erased 9.1 s later) is at least 140 ms away in the beat period (C3-L12-013).
 */
const ECG12_MARK_MARGIN_MS = 140;

/** What a step of the search reads from the screen of the diagnostic ECG. */
interface Ecg12FrameReading {
  /** The text of the time block; `undefined` while a technical text covers it. */
  readonly clock: string | undefined;
  /** The x positions of the QRS triangles, joined: it changes when one appears or is erased. */
  readonly marks: string;
  /** The text of the HR field. */
  readonly hr: string;
}

/** What the search of {@link MonitorC3Page.advanceToQuietEcg12Frame} is told. */
export interface Ecg12QuietSearch {
  /** The time between two beats of the patient in ms: the triangles repeat with it. */
  readonly beatPeriodMs: number;
  /** The page time the search only watches before it may accept a frame, in ms: at least two beats. */
  readonly learnMs: number;
  /** The most page time the search may take in all, in ms. */
  readonly maxMs: number;
}

/** What a step of the quiet-frame search reads from the screen. */
interface FrameReading {
  /** The text of the time block; `undefined` while a technical text of the status/alarm line covers it (C3-SCR-015). */
  readonly clock: string | undefined;
  readonly heart: boolean;
  /**
   * What changes once a second in the NIBP field while the interval mode is selected: the text of
   * the countdown and whether the clock symbol shows; empty without the interval mode (C3-NBP-016).
   */
  readonly nibp: readonly string[];
  /** The texts of the counters of the therapy panel and the filled twelfths of the analysis progress bar, which change once a second; empty while no panel is drawn (C3-MAN-013, C3-AED-019). */
  readonly panel: readonly string[];
  /** `STIM` shows in curve field 1 (C3-PAC-042). */
  readonly stim: boolean;
  /** The large lozenge shows in curve field 1 (C3-PAC-044). */
  readonly lozenge: boolean;
  /** The time of the newest pulse whose spike is on the screen, in session ms; `undefined` without a spike (C3-PAC-045). */
  readonly pulseAt: number | undefined;
  /** The text of the HR field, which changes at the QRS complexes while the pacer paces. */
  readonly hr: string;
}

/** A range of times in ms. */
interface TimeRange {
  readonly min: number;
  readonly max: number;
}

/** Whether a time is inside a range of the quiet-frame search. */
function within(value: number, range: TimeRange): boolean {
  return value >= range.min && value <= range.max;
}

/**
 * Follows a symbol that is on and off step by step. Its dwell times are learnt from the episodes
 * it has been seen to complete, so a frame can be placed away from the edge that has passed and
 * from the edge that comes (C3-PAC-042, C3-PAC-044).
 */
class Blinker {
  private state: boolean | undefined;
  private sinceEdge = Number.POSITIVE_INFINITY;
  private elapsedMs = 0;
  private changed = false;
  private readonly dwell = new Map<boolean, number>();

  /** Takes the reading of the next step. */
  public step(value: boolean): void {
    this.elapsedMs += QUIET_STEP_MS;
    if (this.state === undefined || value === this.state) {
      this.sinceEdge += QUIET_STEP_MS;
    } else {
      if (Number.isFinite(this.sinceEdge)) {
        this.dwell.set(this.state, this.sinceEdge);
      }
      this.sinceEdge = 0;
      this.changed = true;
    }
    this.state = value;
  }

  /** What the search saw of the symbol, for the message of a search that failed. */
  public describe(): string {
    const dwells = [...this.dwell].map(([on, ms]) => `${on ? "on" : "off"} ${String(ms)} ms`);
    return `${String(this.state)} for ${String(this.sinceEdge)} ms (${dwells.join(", ")})`;
  }

  /**
   * The symbol is {@link PACE_MARGIN_MS} or more from its last edge and from the next one it is
   * expected to have, or it holds its state since {@link STEADY_AFTER_MS} and twice its dwell
   * (`STIM` while the DEMAND pacer is inhibited, a stopped pacer).
   */
  public isQuiet(): boolean {
    if (this.state === undefined) {
      return false;
    }
    const dwell = this.dwell.get(this.state);
    if (!this.changed || this.sinceEdge >= Math.max(STEADY_AFTER_MS, 2 * (dwell ?? 0))) {
      return this.elapsedMs >= STEADY_AFTER_MS;
    }
    return (
      this.sinceEdge >= PACE_MARGIN_MS &&
      dwell !== undefined &&
      dwell - this.sinceEdge >= PACE_MARGIN_MS
    );
  }
}

/**
 * Follows the markers of the pacer while it paces: `STIM`, the large lozenge, the heart symbol, the
 * pace pulses and the HR field. The frame is quiet when none of them is about to change;
 * it applies as soon as one marker of the pacer has been seen.
 */
class PaceTracker {
  private readonly stim = new Blinker();
  private readonly lozenge = new Blinker();
  private readonly heart = new Blinker();
  private seen = false;
  private pulseAt: number | undefined;
  private pulseVisible = false;
  private periodMs: number | undefined;
  private sincePulse = 0;
  private hr = "";
  private sinceHr = Number.POSITIVE_INFINITY;

  /** Takes the reading of the next step. */
  public step(frame: FrameReading): void {
    this.stim.step(frame.stim);
    this.lozenge.step(frame.lozenge);
    this.heart.step(frame.heart);
    this.seen ||= frame.stim || frame.lozenge || frame.pulseAt !== undefined;
    this.pulseVisible = frame.pulseAt !== undefined;
    this.sincePulse += QUIET_STEP_MS;
    if (frame.pulseAt !== undefined && frame.pulseAt !== this.pulseAt) {
      this.periodMs = this.pulseAt === undefined ? undefined : frame.pulseAt - this.pulseAt;
      this.pulseAt = frame.pulseAt;
      this.sincePulse = 0;
    }
    this.sinceHr = frame.hr === this.hr ? this.sinceHr + QUIET_STEP_MS : 0;
    this.hr = frame.hr;
  }

  /** What the search saw of the markers of the pacer, for the message of a search that failed. */
  public describe(): string {
    return `pacer: STIM ${this.stim.describe()}; lozenge ${this.lozenge.describe()}; heart ${this.heart.describe()}; pulse every ${String(this.periodMs)} ms, last ${String(this.sincePulse)} ms ago; HR unchanged for ${String(this.sinceHr)} ms`;
  }

  /** Whether the pacer is on the screen and the pace markers decide the frame. */
  public isActive(): boolean {
    return this.seen;
  }

  /**
   * No pulse is about to be delivered or has just been: none shows, the pulses stopped (two periods
   * or {@link STEADY_AFTER_MS} without one), or the frame is {@link PACE_MARGIN_MS} or more from the
   * last pulse and from the next.
   */
  private isPulseQuiet(): boolean {
    if (!this.pulseVisible) {
      return true;
    }
    if (this.periodMs === undefined) {
      return this.sincePulse >= STEADY_AFTER_MS;
    }
    const stopped = this.sincePulse >= 2 * this.periodMs;
    return (
      stopped ||
      (this.sincePulse >= PACE_MARGIN_MS && this.periodMs - this.sincePulse >= PACE_MARGIN_MS)
    );
  }

  /** None of the pace markers is about to change. */
  public isQuiet(): boolean {
    return (
      this.isPulseQuiet() &&
      this.sinceHr >= HR_STEADY_MS &&
      this.stim.isQuiet() &&
      this.lozenge.isQuiet() &&
      this.heart.isQuiet()
    );
  }
}

/** Follows the heart symbol, the time block and the NIBP countdown step by step and says when the frame is quiet. */
class QuietFrameTracker {
  private sinceHeart = Number.POSITIVE_INFINITY;
  private sinceClock = Number.POSITIVE_INFINITY;
  private sinceNibp: number[] = [];
  private nibp: readonly string[];
  private heartSteps = 0;
  private clockChanges = 0;
  private clock: string | undefined;
  private panel: readonly string[];
  private sincePanel: number[];
  private livePanel: boolean[];
  private elapsedMs = 0;
  private readonly pace = new PaceTracker();

  public constructor(first: FrameReading) {
    this.clock = first.clock;
    this.nibp = first.nibp;
    this.sinceNibp = first.nibp.map(() => Number.POSITIVE_INFINITY);
    this.panel = first.panel;
    this.sincePanel = first.panel.map(() => Number.POSITIVE_INFINITY);
    this.livePanel = first.panel.map(() => false);
  }

  /** Follows the counters of the panel: which ones change, and when each changed last. */
  private followPanel(frame: FrameReading): boolean {
    const sameShape = frame.panel.length === this.panel.length;
    const changedNow = frame.panel.map(
      (value, index) => !sameShape || value !== this.panel.at(index),
    );
    this.sincePanel = frame.panel.map((_value, index) =>
      changedNow.at(index) === true ? 0 : (this.sincePanel.at(index) ?? 0) + QUIET_STEP_MS,
    );
    this.livePanel = frame.panel.map(
      (_value, index) => changedNow.at(index) === true || this.livePanel.at(index) === true,
    );
    this.panel = frame.panel;
    return (
      this.elapsedMs >= PANEL_WATCH_MS &&
      this.sincePanel.every(
        (since, index) => this.livePanel.at(index) !== true || within(since, QUIET_AFTER_PANEL_MS),
      )
    );
  }

  /** Takes the reading of the next step (one step of {@link QUIET_STEP_MS} after the one before). */
  public isQuiet(frame: FrameReading): boolean {
    const changed = frame.clock !== this.clock;
    this.sinceHeart = frame.heart ? 0 : this.sinceHeart + QUIET_STEP_MS;
    this.sinceClock = changed ? 0 : this.sinceClock + QUIET_STEP_MS;
    this.sinceNibp = frame.nibp.map((value, index) =>
      value === this.nibp.at(index) ? (this.sinceNibp.at(index) ?? 0) + QUIET_STEP_MS : 0,
    );
    this.heartSteps += frame.heart ? 1 : 0;
    this.clockChanges += changed ? 1 : 0;
    this.clock = frame.clock;
    this.nibp = frame.nibp;
    this.elapsedMs += QUIET_STEP_MS;
    this.pace.step(frame);
    const panelQuiet = frame.panel.length === 0 || this.followPanel(frame);
    return panelQuiet && this.isHeartQuiet() && this.isClockQuiet(frame);
  }

  /**
   * The heart symbol is away from its edges: with the pacer on the screen, together with the other
   * markers of the pacer. A heart that never showed within {@link HEART_ABSENT_MS} does not beat
   * (asystole) and has no edge.
   */
  private isHeartQuiet(): boolean {
    if (this.pace.isActive()) {
      return this.pace.isQuiet();
    }
    return (
      within(this.sinceHeart, QUIET_AFTER_HEART_MS) ||
      (this.heartSteps === 0 && this.elapsedMs >= HEART_ABSENT_MS)
    );
  }

  /** The time block and the NIBP signals are away from their edges. */
  private isClockQuiet(frame: FrameReading): boolean {
    return (
      (frame.clock === undefined || within(this.sinceClock, QUIET_AFTER_CLOCK_MS)) &&
      this.sinceNibp.every((since) => within(since, QUIET_AFTER_NIBP_MS))
    );
  }

  /** Whether a marker of the pacer has been on the screen: the search needs more steps to learn their periods. */
  public isPacing(): boolean {
    return this.pace.isActive();
  }

  /** What the search saw, for the message of a search that failed. */
  public describe(): string {
    const pace = this.pace.isActive() ? `; ${this.pace.describe()}` : "";
    return `the heart showed in ${String(this.heartSteps)} steps, the clock changed ${String(this.clockChanges)} times${pace}`;
  }
}

/**
 * Follows the clock, the HR value and the QRS triangles of the diagnostic ECG step by step and says
 * when the frame is quiet (see {@link ECG12_MARK_MARGIN_MS}).
 */
class Ecg12FrameTracker {
  private elapsedMs = 0;
  private sinceClock = Number.POSITIVE_INFINITY;
  private sinceHr = Number.POSITIVE_INFINITY;
  private clock: string | undefined;
  private hr: string;
  private marks: string;
  private readonly changes: number[] = [];

  public constructor(
    first: Ecg12FrameReading,
    private readonly search: Ecg12QuietSearch,
  ) {
    this.clock = first.clock;
    this.hr = first.hr;
    this.marks = first.marks;
  }

  /** Takes the reading of the next step (one step of {@link QUIET_STEP_MS}) and says whether the frame is quiet. */
  public isQuiet(frame: Ecg12FrameReading): boolean {
    this.elapsedMs += QUIET_STEP_MS;
    this.sinceClock = frame.clock === this.clock ? this.sinceClock + QUIET_STEP_MS : 0;
    this.sinceHr = frame.hr === this.hr ? this.sinceHr + QUIET_STEP_MS : 0;
    if (frame.marks !== this.marks) {
      this.changes.push(this.elapsedMs);
    }
    this.clock = frame.clock;
    this.hr = frame.hr;
    this.marks = frame.marks;
    return (
      this.elapsedMs >= this.search.learnMs &&
      (frame.clock === undefined || within(this.sinceClock, QUIET_AFTER_CLOCK_MS)) &&
      this.sinceHr >= HR_STEADY_MS &&
      this.changes.every((at) => this.isAwayFrom(at))
    );
  }

  /** The frame is {@link ECG12_MARK_MARGIN_MS} or more from the moment `at` and from its repeats one beat apart. */
  private isAwayFrom(at: number): boolean {
    const phase = (this.elapsedMs - at) % this.search.beatPeriodMs;
    return (
      phase >= ECG12_MARK_MARGIN_MS && this.search.beatPeriodMs - phase >= ECG12_MARK_MARGIN_MS
    );
  }

  /** What the search saw, for the message of a search that failed. */
  public describe(): string {
    return `the time block changed ${String(this.sinceClock)} ms ago, the HR value ${String(this.sinceHr)} ms ago, the triangles changed at ${this.changes.join(", ")} ms of ${String(this.elapsedMs)} ms`;
  }
}

/**
 * Page object of a MonitorC3 on its device page `/d/<CODE>/monitor-c3`. The page clock is paused:
 * nothing on the device moves unless `advance` moves it, so waits are waits for states, never
 * sleeps (TE-03).
 */
export class MonitorC3Page {
  private readonly page: Page;
  private spentMs = 0;
  private readonly voiceRequests: string[] = [];

  public constructor(page: Page) {
    this.page = page;
  }

  /**
   * Opens the device page of a session at 1920x1080 with the page clock paused at
   * {@link PAGE_START_MS} plus 100 ms, and waits until the device joined and shows its (switched
   * off) screen and its fonts are loaded. With `profileId` the device runs that built-in setup
   * profile (the developer query parameter `profile`, OQ-276) instead of the factory profile.
   */
  public async open(sessionCode: string, profileId?: string): Promise<void> {
    await this.page.setViewportSize(STAGE_VIEWPORT);
    await pauseClockAtStart(this.page, PAGE_START_MS);
    this.page.on("request", (request): void => {
      if (VOICE_FILE.test(request.url())) {
        this.voiceRequests.push(request.url());
      }
    });
    const query = profileId === undefined ? "" : `?profile=${encodeURIComponent(profileId)}`;
    await this.page.goto(`/d/${sessionCode}/monitor-c3${query}`);
    await this.screen().waitFor();
    await this.page.evaluate(async (): Promise<void> => {
      await document.fonts.ready;
    });
  }

  /** The 640 x 480 screen. */
  public screen(): Locator {
    return this.page.getByTestId("monitor-c3-screen");
  }

  /** The files of the voice prompts the page has asked for since it opened, in the order of the requests (C3-SND-011). */
  public voicePrompts(): readonly string[] {
    return this.voiceRequests;
  }

  /** The fill of the screen background: `#000000` in the dark palette, `#FFFFFF` in the light one (C3-SCR-076, C3-SCR-081). */
  public async paletteBackground(): Promise<string | null> {
    return this.screen().getByTestId("screen-back").locator("rect").first().getAttribute("fill");
  }

  /** The speaker symbol of the `QRS/PT` softkey: `data-level` is `crossed`, `plain`, `oneWave`, `twoWaves` or `threeWaves` (C3-ECG-023). */
  public speaker(): Locator {
    return this.screen().locator("[data-symbol='speaker']");
  }

  /** The softkey context menu over a softkey (C3-SCR-057). */
  public softkeyMenu(): Locator {
    return this.screen().getByTestId("softkey-menu");
  }

  /** The context menu of a field or curve (C3-SCR-050). */
  public contextMenu(): Locator {
    return this.screen().getByTestId("context-menu");
  }

  /** The status/alarm line of the monitoring view (C3-SCR-009). */
  public statusLine(): Locator {
    return this.screen().getByTestId("status-line");
  }

  /** The sound hint outside the device. */
  public audioHint(): Locator {
    return this.page.getByText(AUDIO_HINT);
  }

  /** The hotspot or the dial with this name. */
  public control(name: ControlName): Locator {
    return this.page.getByRole("button", { name, exact: true });
  }

  /** Presses the jog dial by its accessible name in another language of the device than English. */
  public async pressDialNamed(name: string): Promise<void> {
    await this.page.getByRole("button", { name, exact: true }).focus();
    await this.page.keyboard.press("Enter");
  }

  /** A lamp of the front panel by its LED (`operating`, `power`, `jogdial`). */
  public led(id: string): Locator {
    return this.page.locator(`[data-led-id="${id}"]`);
  }

  /** The time block of the status/alarm line: the clock or the deployment time with its symbol. */
  public timeBlock(): Locator {
    return this.screen().getByTestId("time-block");
  }

  /** A parameter field of the screen by its field id (`parameter1` is HR, `parameter2` SpO2, `parameter5` CO2). */
  public parameterField(field: string): Locator {
    return this.screen().locator(`[data-testid="parameter-field"][data-field="${field}"]`);
  }

  /** The NIBP user interface over curve fields 3 and 4 (C3-NBP-001). */
  public nibpInterface(): Locator {
    return this.screen().getByTestId("nibp-interface");
  }

  /** The main menu at the right edge of the curve area (C3-OPT-028). */
  public mainMenu(): Locator {
    return this.screen().getByTestId("main-menu");
  }

  /** The submenu to the left of the main menu (C3-OPT-030). */
  public subMenu(): Locator {
    return this.screen().getByTestId("sub-menu");
  }

  /** The message line, which shows the Not Implemented notice (C3-OPT-001). */
  public messageLine(): Locator {
    return this.screen().getByTestId("message-line");
  }

  /**
   * Moves the page clock forward and runs everything that is due.
   *
   * @throws Error when the test would spend more than {@link PAGE_TIME_BUDGET_MS} of page time,
   *   because the web app measures the session clock again once a minute.
   */
  public async advance(ms: number): Promise<void> {
    this.spentMs += ms;
    if (this.spentMs > PAGE_TIME_BUDGET_MS) {
      throw new Error(
        `The test spent ${String(this.spentMs)} ms of page time. The web app measures the session clock again after 60 s (SYNC_INTERVAL_MS), which would move the time of the device in the middle of the test; keep a test below ${String(PAGE_TIME_BUDGET_MS)} ms.`,
      );
    }
    await this.page.clock.runFor(ms);
  }

  /** Unlocks the audio with a click that touches no control. */
  public async unlockAudio(): Promise<void> {
    await this.page.mouse.click(GESTURE_POINT.x, GESTURE_POINT.y);
  }

  /** Unlocks the audio, presses On/Off and lets the start-up run until the monitoring view is complete (C3-PWR-010). */
  public async boot(): Promise<void> {
    await this.unlockAudio();
    await this.press("On/Off");
    await this.advance(BOOT_MS);
    await this.screen().and(this.page.locator('[data-screen="home"]')).waitFor();
  }

  /**
   * Unlocks the audio, presses Manual and lets the shortened start-up and the 1.5 s of the switch to
   * the manual panel run (C3-PWR-002, C3-MAN-004): the panel of manual mode is drawn at the end.
   */
  public async bootInManual(): Promise<void> {
    await this.unlockAudio();
    await this.press("Manual");
    await this.advance(SHORT_BOOT_MS + MANUAL_ENTRY_MS);
    await this.screen().and(this.page.locator('[data-screen="home"]')).waitFor();
  }

  /**
   * Unlocks the audio, presses AED and lets the shortened start-up run (C3-PWR-002, C3-PWR-010):
   * AED mode is entered with the complete home screen; its state starts at the key press and its
   * panel needs no further switch (C3-AED-004, OQ-674).
   */
  public async bootInAed(): Promise<void> {
    await this.unlockAudio();
    await this.press("AED");
    await this.advance(SHORT_BOOT_MS);
    await this.screen().and(this.page.locator('[data-screen="home"]')).waitFor();
  }

  /** The grid of the diagnostic ECG: the twelve cells with their labels and the 1 mV mark (C3-L12-009). */
  public ecg12Grid(): Locator {
    return this.screen().getByTestId("ecg12-grid");
  }

  /** The destination dialog of `Send` (SC-238, C3-TX-003). */
  public ecg12DestinationDialog(): Locator {
    return this.screen().getByTestId("ecg12-destination-dialog");
  }

  /** The rows of the destination dialog (C3-TX-004); `data-state` is `highlight` or `plain`. */
  public ecg12DestinationRows(): Locator {
    return this.screen().getByTestId("ecg12-destination-row");
  }

  /** The symbol of a 12-lead ECG transmission in the status line; `data-phase` is `connecting`, `sending` or `succeeded` (C3-TX-008). */
  public transmissionSymbol(): Locator {
    return this.screen().locator('[data-symbol="ecg12-transmission"]');
  }

  /** The band of the diagnostic ECG with its speed, state and filter texts and its softkey labels (C3-L12-014). */
  public ecg12Band(): Locator {
    return this.screen().getByTestId("ecg12-band");
  }

  /** The patient dialog over the frozen grid (C3-L12-027). */
  public ecg12Dialog(): Locator {
    return this.screen().getByTestId("ecg12-dialog");
  }

  /** The therapy panel of manual and AED mode (C3-MAN-005, C3-AED-011). */
  public therapyPanel(): Locator {
    return this.screen().getByTestId("therapy-panel");
  }

  /** The pacer panel with the left column and the value fields (C3-PAC-009). */
  public pacerPanel(): Locator {
    return this.screen().getByTestId("pacer-panel");
  }

  /** The picture of the electrode placement (C3-PAC-003). */
  public placementPicture(): Locator {
    return this.screen().getByTestId("pacer-placement");
  }

  /** `STIM` in curve field 1 while it shows (C3-PAC-042). */
  public stimMarker(): Locator {
    return this.screen().getByTestId("pacer-stim");
  }

  /** The large lozenge in the heart row of curve field 1 while it stands (C3-PAC-044). */
  public largeLozenge(): Locator {
    return this.screen().getByTestId("pacer-lozenge-large");
  }

  /** The spikes of the delivered pulses that are on the sweep (C3-PAC-045). */
  public pacerSpikes(): Locator {
    return this.screen().getByTestId("pacer-spike");
  }

  /** A counter of the therapy panel: row 0 the mode clock, row 1 the shock counter, row 2 the CPR timer (C3-MAN-013). */
  public counter(row: 0 | 1 | 2): Locator {
    return this.screen().locator(`[data-testid="counter"][data-row="${String(row)}"]`);
  }

  /** The instruction line of the panel (C3-MAN-014). */
  public instructionLine(): Locator {
    return this.screen().getByTestId("instruction-line");
  }

  /** Presses and releases a control. */
  public async press(name: ControlName): Promise<void> {
    await this.control(name).click();
  }

  /** Holds a control down for `holdMs` of page time and releases it. */
  public async hold(name: ControlName, holdMs: number): Promise<void> {
    await this.control(name).hover();
    await this.page.mouse.down();
    await this.advance(holdMs);
    await this.page.mouse.up();
  }

  /** Turns the jog dial by whole detents with its keys; down is clockwise (C3-CTL-052). */
  public async turnDial(detents: number): Promise<void> {
    await this.control("Jog dial").focus();
    const key = detents < 0 ? "ArrowUp" : "ArrowDown";
    for (let step = 0; step < Math.abs(detents); step += 1) {
      await this.page.keyboard.press(key);
    }
  }

  /** Presses the jog dial with the keyboard (Enter on the focused dial, C3-CTL-052). */
  public async pressDial(): Promise<void> {
    await this.control("Jog dial").focus();
    await this.page.keyboard.press("Enter");
  }

  /** Takes the focus off the control that has it, so that no focus ring shows in a baseline. */
  public async releaseFocus(): Promise<void> {
    await this.page.evaluate((): void => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    });
  }

  /**
   * Steps the page clock until the time block of the status line changes, which is the instant a
   * second of the session clock has passed, and then 500 ms further. The steps are fixed, so the
   * instant is the same in every run, and the frame is 400 ms or more from both edges of a second.
   */
  public async advanceToMiddleOfSecond(): Promise<void> {
    const before = await this.timeBlock().textContent();
    for (let step = 0; step < SECOND_POLL_MAX_STEPS; step += 1) {
      await this.advance(SECOND_POLL_STEP_MS);
      if ((await this.timeBlock().textContent()) !== before) {
        await this.advance(SECOND_FREEZE_AFTER_MS);
        return;
      }
    }
    throw new Error("The time block did not change: the clock on the screen does not run.");
  }

  /**
   * Steps the page clock until the frame is quiet: the heart symbol is off and not about to light,
   * and the time block (when a technical text does not cover it) did not change just now and will
   * not change soon. The steps are fixed and the
   * session is deterministic, so the instant is the same in every run, and every blink and every
   * change of the clock is 120 ms or more away from it. The updates of the values are not
   * tracked: a constant patient gives the same values at each of them.
   */
  public async advanceToQuietFrame(): Promise<void> {
    const tracker = new QuietFrameTracker(await this.readFrame());
    let limit = QUIET_MAX_STEPS;
    let learning = false;
    for (let step = 0; step < limit; step += 1) {
      await this.advance(QUIET_STEP_MS);
      if (tracker.isQuiet(await this.readFrame())) {
        return;
      }
      if (!learning && tracker.isPacing()) {
        learning = true;
        limit += PACE_LEARN_STEPS;
      }
    }
    throw new Error(
      `The heart symbol and the clock on the screen never met a quiet frame (${tracker.describe()}).`,
    );
  }

  /**
   * Steps the page clock until the frame of the diagnostic ECG is quiet (see
   * {@link ECG12_MARK_MARGIN_MS}): the search watches for `learnMs` first, so that it has seen the
   * triangles change, and then takes the first quiet frame. The steps are fixed and the session is
   * deterministic, so the instant is the same in every run, and every change on the screen is 120 ms
   * or more away from it.
   *
   * @throws Error when no frame is quiet within `maxMs`.
   */
  public async advanceToQuietEcg12Frame(search: Ecg12QuietSearch): Promise<void> {
    const tracker = new Ecg12FrameTracker(await this.readEcg12Frame(), search);
    for (let spent = 0; spent < search.maxMs; spent += QUIET_STEP_MS) {
      await this.advance(QUIET_STEP_MS);
      if (tracker.isQuiet(await this.readEcg12Frame())) {
        return;
      }
    }
    throw new Error(
      `The diagnostic ECG never showed a quiet frame within ${String(search.maxMs)} ms (${tracker.describe()}).`,
    );
  }

  /** The text of the time block, the QRS triangles and the HR text of the diagnostic ECG, read in one call. */
  private async readEcg12Frame(): Promise<Ecg12FrameReading> {
    return this.screen().evaluate((screen): Ecg12FrameReading => {
      const marks = [...screen.querySelectorAll("[data-testid='ecg12-qrs-marker'] polygon")]
        .map((marker) => marker.getAttribute("points") ?? "")
        .join(";");
      return {
        clock: screen.querySelector("[data-testid='time-block']")?.textContent ?? undefined,
        marks,
        hr:
          screen.querySelector("[data-testid='parameter-field'][data-field='parameter1']")
            ?.textContent ?? "",
      };
    });
  }

  /** The text of the time block, whether the heart symbol is drawn, the NIBP second signals and the counters of the panel, read in one call. */
  private async readFrame(): Promise<FrameReading> {
    return this.screen().evaluate((screen): FrameReading => {
      const field = screen.querySelector(
        "[data-testid='parameter-field'][data-field='parameter4']",
      );
      const countdown = [...(field?.querySelectorAll("text") ?? [])]
        .map((text) => text.textContent)
        .find((content) => /^(\d\d|--):(\d\d|--)$/u.test(content));
      const counters = [...screen.querySelectorAll("[data-testid='counter'] text")].map(
        (text) => text.textContent,
      );
      const progress = screen
        .querySelector("[data-testid='analysis-progress']")
        ?.getAttribute("data-steps");
      const newestPulse = (): number | undefined => {
        const times = [...screen.querySelectorAll("[data-testid='pacer-spike']")].map((spike) =>
          Number(spike.getAttribute("data-at")),
        );
        return times.length === 0 ? undefined : Math.max(...times);
      };
      const present = (selector: string): boolean => screen.querySelector(selector) !== null;
      const hrText = (): string =>
        screen.querySelector("[data-testid='parameter-field'][data-field='parameter1']")
          ?.textContent ?? "";
      return {
        clock: screen.querySelector("[data-testid='time-block']")?.textContent ?? undefined,
        panel: progress === null || progress === undefined ? counters : [...counters, progress],
        heart: screen.querySelector("[data-symbol='heart']") !== null,
        stim: present("[data-testid='pacer-stim']"),
        lozenge: present("[data-testid='pacer-lozenge-large']"),
        pulseAt: newestPulse(),
        hr: hrText(),
        nibp:
          countdown === undefined
            ? []
            : [countdown, String(field?.querySelector("[data-symbol='clock']") !== null)],
      };
    });
  }
}
