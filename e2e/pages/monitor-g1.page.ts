import type { CreateSessionResponse, ElectrodeId } from "@openresus/protocol";

import { test } from "../fixtures/test.js";
import { InstructorConnection } from "../support/instructor-connection.js";
import { pinDeviceClient } from "./control-panel.page.js";
import { PAGE_START_MS } from "./monitor-b8.page.js";
import { pauseClockAtStart } from "./page-clock.js";

import type { InstructorControl } from "../support/instructor-connection.js";
import type { ServerControl } from "../support/server-control.js";
import type { Locator, Page } from "@playwright/test";

/** The period of the frame callbacks of the page clock in ticks (one display frame). */
const FRAME_PERIOD_TICKS = 16;

/** A document that carries the page clock and starts no application. */
const BLANK_DOCUMENT = "data:text/html,<title>clock</title>";

/** The ticks a page starts with when nothing delays the load; the wall time keeps this distance from the ticks. */
const NOMINAL_START_TICKS = 2;

/** The size of a viewport in CSS px. */
export interface G1Viewport {
  readonly width: number;
  readonly height: number;
}

/** The landscape stage at scale 1 (G1-STG-002). */
export const LANDSCAPE_VIEWPORT: G1Viewport = { width: 1280, height: 720 };

/**
 * The portrait phone window of the baselines: the portrait stage is scaled by 776 / 844 into the window
 * minus the 68 px bar of the menu button (DM-20, DM-24).
 */
export const PORTRAIT_VIEWPORT: G1Viewport = { width: 390, height: 844 };

/**
 * The portrait stage at scale 1 (G1-STG-002): the window is the stage and the 68 px bar under it
 * (DM-24), so a rectangle of the layout tables is at its stage position on the page.
 */
export const PORTRAIT_SCALE_ONE_VIEWPORT: G1Viewport = { width: 390, height: 912 };

/** A large landscape viewport: the landscape stage at scale 1.5 (G1-STG-004). */
export const LARGE_VIEWPORT: G1Viewport = { width: 1920, height: 1080 };

/** The box of an element on the page in CSS px. */
export interface G1Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The size of the document and of the viewport, to see that nothing scrolls (G1-STG-030). */
export interface ScrollSizes {
  readonly document: G1Viewport;
  readonly viewport: G1Viewport;
}

/** What a sweep canvas holds: the pixels with ink (not transparent) and where they are, in logical px of the band. */
export interface Ink {
  /** The width and height of the band the canvas covers, in logical px. */
  readonly band: G1Viewport;
  /** Backing pixels per logical px (the stage scale times the device pixel ratio). */
  readonly scale: number;
  /** How many backing pixels have ink. */
  readonly pixels: number;
  /** The columns (backing pixels) that have ink. */
  readonly columns: number;
  /** The left-most and right-most column with ink, in logical px; -1 when there is none. */
  readonly left: number;
  readonly right: number;
  /** The highest and lowest row with ink, in logical px; -1 when there is none. */
  readonly top: number;
  readonly bottom: number;
  /** The colour of the most opaque pixel, `rgb(r, g, b)`; empty when there is no ink. */
  readonly colour: string;
}

/** The regions of the NIBP row: their boxes never change, whatever the phase (G1-NBP-016). */
export const NIBP_REGIONS = [
  "nibp.row",
  "nibp.name",
  "nibp.button",
  "nibp.status",
  "nibp.bar",
  "nibp.label",
  "nibp.number",
  "nibp.mean",
] as const;

/** The regions of the Defibrillation block: their boxes never change, whatever the phase (G1-DEF-016). */
export const DEFI_REGIONS = [
  "defi.block",
  "defi.title",
  "defi.sync",
  "defi.well",
  "defi.energyDown",
  "defi.energyLabel",
  "defi.energyValue",
  "defi.energyUp",
  "defi.charge",
  "defi.shock",
  "defi.status",
] as const;

/** The regions of the Pacing block: their boxes never change, whatever the state (G1-PAC-012). */
export const PACE_REGIONS = [
  "pace.block",
  "pace.title",
  "pace.state",
  "pace.rateWell",
  "pace.rateLabel",
  "pace.rateDown",
  "pace.rateValue",
  "pace.rateUp",
  "pace.curWell",
  "pace.curLabel",
  "pace.curDown",
  "pace.curValue",
  "pace.curUp",
  "pace.button",
] as const;

/** The outline of a focused element as the browser computes it (G1-SCR-016). */
export interface FocusRing {
  readonly width: string;
  readonly colour: string;
  readonly offset: string;
}

/** A session that allows only MonitorG1, with the instructor connected. */
export interface G1Session {
  readonly created: CreateSessionResponse;
  readonly instructor: InstructorConnection;
}

/**
 * Creates a session that allows MonitorG1 only and connects the instructor; with `run` the run is
 * started too, so that the run record logs the actions of the device. The connection ends with
 * `page`.
 */
export async function startMonitorG1Session(
  page: Page,
  serverControl: InstructorControl & Pick<ServerControl, "createSession">,
  run: boolean,
): Promise<G1Session> {
  const created = await serverControl.createSession(["monitor-g1"]);
  const instructor = await InstructorConnection.join(created, serverControl);
  test.info().annotations.push({ type: "session", description: created.sessionCode });
  page.once("close", () => {
    instructor.close();
  });
  if (run) {
    await instructor.command({ type: "startRun" });
  }
  return { created, instructor };
}

/** The parts that a switch of the patient puts on or takes off (the ECG cable is {@link setEcgCable}). */
export type G1Part = "pads" | "nibpCuff" | "spo2Probe" | "co2Line";

/** The instructor puts a part on the patient or takes it off; the other parts stay as they are. */
export async function setPart(
  instructor: InstructorConnection,
  attachment: G1Part,
  value: boolean,
): Promise<void> {
  await instructor.command({ type: "setAttachment", attachment, value });
}

/** The instructor connects a cable to the patient (`none` takes it off) and names the electrodes that are off. */
export async function setEcgCable(
  instructor: InstructorConnection,
  set: "none" | "limb3" | "limb5" | "twelveLead",
  off: readonly ElectrodeId[] = [],
): Promise<void> {
  await instructor.command({
    type: "setAttachment",
    attachment: "ecgLeads",
    value: { set, off: [...off] },
  });
}

/**
 * Page object of a MonitorG1 on its device page `/d/<CODE>/monitor-g1`: one screen on a landscape
 * or a portrait stage (ADR 0029). The page clock is paused, so a screenshot does not depend on the
 * time it was taken at. Selectors prefer role and accessible name (TE-11); a region of the layout
 * tables is found by its `data-region` (G1-STG-010).
 */
export class MonitorG1Page {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /** Opens the device page of a session at a viewport; the orientation of the page follows it (G1-STG-003). */
  public async open(sessionCode: string, viewport: G1Viewport): Promise<void> {
    await this.page.setViewportSize(viewport);
    await pinDeviceClient(this.page);
    await pauseClockAtStart(this.page, PAGE_START_MS);
    await this.alignFrameGrid();
    await this.page.goto(`/d/${sessionCode}/monitor-g1`);
    await this.waitUntilDrawn();
  }

  /**
   * Fixes the phase of the display frames against the wall time of the page clock. When a page
   * loads, Playwright replays the clock with the real time that passed between its calls, so the
   * ticks of the page start at 1 to 3 ms (more under load) while its wall time is exactly
   * `PAGE_START_MS + 100`. The frame callbacks of the sweeps fire on the ticks (every 16th), the
   * device reads the wall time, so the same test would draw its sweeps at a wall time that differs
   * from run to run (testing.md "Order independence"). The ticks go on to the next multiple of
   * {@link FRAME_PERIOD_TICKS} (one frame, drawn at once) and the wall time is set to a fixed
   * distance from the ticks: from then on a frame is at the same wall time whatever the real time
   * at the load was.
   */
  private async alignFrameGrid(): Promise<void> {
    await this.page.goto(BLANK_DOCUMENT);
    const ticks = await this.page.evaluate((): number => performance.now());
    const target = FRAME_PERIOD_TICKS * Math.ceil((ticks + 1) / FRAME_PERIOD_TICKS);
    await this.page.clock.runFor(target - ticks);
    await this.page.clock.setSystemTime(PAGE_START_MS + 100 - NOMINAL_START_TICKS + target);
  }

  /** Moves the page clock forward and draws every frame that is due. */
  public async advance(ms: number): Promise<void> {
    await this.page.clock.runFor(ms);
  }

  /** The canvases of the three sweeps, in the order of the rows: ECG, SpO2, CO2. */
  public sweepCanvases(): Locator {
    return this.root().getByTestId("sweep-canvas");
  }

  /** Reads the pixels of the sweep canvas of a trace band: where its ink is (the trace or the dashed baseline). */
  public async inkOf(region: "ecg.trace" | "spo2.trace" | "co2.trace"): Promise<Ink> {
    return this.inkOfCanvas(this.region(region).locator("canvas").first());
  }

  /** Reads the pixels of the marker layer over the ECG band, the second canvas of the band (G1-SYN-003). */
  public async markerInk(): Promise<Ink> {
    return this.inkOfCanvas(this.region("ecg.trace").locator("canvas").nth(1));
  }

  /** How many canvases the ECG band holds: the trace, and the marker layer while SYNC is on. */
  public async ecgCanvasCount(): Promise<number> {
    return this.region("ecg.trace").locator("canvas").count();
  }

  /** The boxes of the regions of the Defibrillation block, by the name of the region. */
  public async defiBoxes(): Promise<Readonly<Record<string, G1Box>>> {
    const entries = await Promise.all(
      DEFI_REGIONS.map(async (name) => [name, await this.boxOf(name)] as const),
    );
    return Object.fromEntries(entries);
  }

  /** The boxes of the regions of the Pacing block, by the name of the region. */
  public async paceBoxes(): Promise<Readonly<Record<string, G1Box>>> {
    const entries = await Promise.all(
      PACE_REGIONS.map(async (name) => [name, await this.boxOf(name)] as const),
    );
    return Object.fromEntries(entries);
  }

  /** The width in px of the fill of the charge bar (G1-SCR-019); at the stage scale 1 it is the width in stage px. */
  public async chargeFillWidth(): Promise<number> {
    return this.region("defi.charge")
      .locator("span")
      .evaluate((fill) => fill.getBoundingClientRect().width);
  }

  /** The box of the fill of the charge bar on the page: its left, bottom and height are the same in every phase (G1-SCR-019). */
  public async chargeFillBox(): Promise<G1Box> {
    return this.region("defi.charge")
      .locator("span")
      .evaluate((fill): G1Box => {
        const { x, y, width, height } = fill.getBoundingClientRect();
        return { x, y, width, height };
      });
  }

  /**
   * Pauses the armed pulse of `SHOCK` at a time of its 1 s cycle with the Web Animations API, so a
   * capture shows the ring at a fixed width; the 0, 500 and 1000 ms edges of the pulse are not used.
   */
  public async pausePulseAt(timeMs: number): Promise<void> {
    await this.region("defi.shock").evaluate((button, time): void => {
      for (const animation of button.getAnimations()) {
        animation.pause();
        animation.currentTime = time;
      }
    }, timeMs);
  }

  /** The name of the animation that runs on `SHOCK`: `none` unless a charge is held (G1-SCR-017). */
  public async shockAnimation(): Promise<string> {
    return this.region("defi.shock").evaluate((button) => getComputedStyle(button).animationName);
  }

  private async inkOfCanvas(canvasLocator: Locator): Promise<Ink> {
    return canvasLocator.evaluate((canvas): Ink => {
      if (!(canvas instanceof HTMLCanvasElement)) {
        throw new Error("The trace band holds no canvas");
      }
      const context = canvas.getContext("2d");
      if (context === null) {
        throw new Error("The canvas has no 2D context");
      }
      const { width, height } = canvas;
      const scale = width / canvas.clientWidth;
      const data = context.getImageData(0, 0, width, height).data;
      const columns = new Set<number>();
      const rows = new Set<number>();
      let strongest = 0;
      let colour = "";
      let pixels = 0;
      for (let at = 0; at < data.length; at += 4) {
        const alpha = data.at(at + 3) ?? 0;
        if (alpha === 0) {
          continue;
        }
        pixels += 1;
        columns.add((at / 4) % width);
        rows.add(Math.floor(at / 4 / width));
        if (alpha > strongest) {
          strongest = alpha;
          colour = `rgb(${String(data.at(at))}, ${String(data.at(at + 1))}, ${String(data.at(at + 2))})`;
        }
      }
      /** The first and the last position of a set in logical px, -1 for an empty set. */
      const extent = (positions: ReadonlySet<number>): readonly [number, number] =>
        positions.size === 0
          ? [-1, -1]
          : [Math.min(...positions) / scale, (Math.max(...positions) + 1) / scale];
      const [left, right] = extent(columns);
      const [top, bottom] = extent(rows);
      return {
        band: { width: canvas.clientWidth, height: canvas.clientHeight },
        scale,
        pixels,
        columns: columns.size,
        left,
        right,
        top,
        bottom,
        colour,
      };
    });
  }

  /** Waits until the screen stands in the faces of the device, so no text is measured in a fallback face. */
  public async waitUntilDrawn(): Promise<void> {
    await this.root().waitFor();
    await this.page.evaluate(async (): Promise<void> => {
      await document.fonts.ready;
    });
  }

  /** Changes the size of the viewport; the layout switches at once when it crosses the square (G1-STG-004). */
  public async resize(viewport: G1Viewport): Promise<void> {
    await this.page.setViewportSize(viewport);
  }

  /** A click in a corner of the page that no control covers: the gesture that hides the sound hint of the host. */
  public async dismissSoundHint(): Promise<void> {
    await this.page.mouse.click(2, 2);
  }

  /** The screen; `data-orientation` is the orientation in force. */
  public root(): Locator {
    return this.page.getByTestId("monitor-g1");
  }

  /** The element at a region of the layout tables, by the name of the region (`stage` is the screen itself, `ecg.row`, `defi.charge`). */
  public region(name: string): Locator {
    return this.page.locator(`[data-region="${name}"]`);
  }

  /** The box of a region on the page. */
  public async boxOf(name: string): Promise<G1Box> {
    const box = await this.region(name).boundingBox();
    if (box === null) {
      throw new Error(`The region ${name} has no box`);
    }
    return box;
  }

  /** The boxes of the regions of the NIBP row, by the name of the region. */
  public async nibpBoxes(): Promise<Readonly<Record<string, G1Box>>> {
    const entries = await Promise.all(
      NIBP_REGIONS.map(async (name) => [name, await this.boxOf(name)] as const),
    );
    return Object.fromEntries(entries);
  }

  /** The width in px of the fill of the cuff bar (G1-SCR-020); at the stage scale 1 it is the width in stage px. */
  public async cuffFillWidth(): Promise<number> {
    return this.region("nibp.bar")
      .locator("span")
      .evaluate((fill) => fill.getBoundingClientRect().width);
  }

  /** The text of a region. */
  public async textOf(name: string): Promise<string> {
    return (await this.region(name).textContent()) ?? "";
  }

  /** A button by its accessible name. */
  public button(name: string | RegExp): Locator {
    return this.root().getByRole("button", { name, exact: typeof name === "string" });
  }

  /** The names of the regions on the screen, in the order of the document. */
  public async regionNames(): Promise<readonly string[]> {
    return this.page
      .locator("[data-region]")
      .evaluateAll((elements) =>
        elements.map((element) => element.getAttribute("data-region") ?? ""),
      );
  }

  /** Whether the text of a region is wider than its box: `scrollWidth` above `clientWidth` (G1-STG-016). */
  public async overflowsHorizontally(name: string): Promise<boolean> {
    return this.region(name).evaluate((element) => element.scrollWidth > element.clientWidth);
  }

  /** The size of the document and of the viewport, to see that nothing scrolls (G1-STG-030). */
  public async scrollSizes(): Promise<ScrollSizes> {
    return this.page.evaluate(() => ({
      document: {
        width: document.documentElement.scrollWidth,
        height: document.documentElement.scrollHeight,
      },
      viewport: { width: window.innerWidth, height: window.innerHeight },
    }));
  }

  /** What the faces of the screen report: the state of each declared face of the family `OpenResus G1`. */
  public async faceStates(): Promise<readonly string[]> {
    return this.page.evaluate(() =>
      [...document.fonts]
        .filter((face) => face.family.replaceAll('"', "") === "OpenResus G1")
        .map((face) => `${face.weight}:${face.status}`)
        .sort(),
    );
  }

  /** The outline of the focused element as the browser computes it. */
  public async focusRing(): Promise<FocusRing> {
    return this.page.evaluate(() => {
      const style = getComputedStyle(document.activeElement ?? document.body);
      return { width: style.outlineWidth, colour: style.outlineColor, offset: style.outlineOffset };
    });
  }

  /** The accessible name or text of the focused element. */
  public async focusedName(): Promise<string> {
    return this.page.evaluate(
      () =>
        document.activeElement?.getAttribute("aria-label") ??
        document.activeElement?.textContent ??
        "",
    );
  }
}
