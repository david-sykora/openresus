import { RhythmIdSchema } from "@openresus/protocol";
import type { EcgPathology } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import { MonitorL15Page, PAGE_START_MS } from "../pages/monitor-l15.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { ThemePage } from "../pages/theme.page.js";
import { expectNoAxeViolations } from "../support/axe.js";
import { DeviceSocketTap } from "../support/device-socket-tap.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";
import { attachEverything } from "../support/journey-steps.js";
import { VALUES_SETTLE_MS, startMonitoring } from "../support/monitoring-setup.js";

import type { TestSession } from "../fixtures/test.js";
import type { ChannelBox } from "../pages/patient-tab.page.js";
import type { ThemeName } from "../pages/theme.page.js";
import type { ServerControl } from "../support/server-control.js";
import type { Locator, Page } from "@playwright/test";

const PHONE = { width: 390, height: 844 } as const;
/** A tablet in portrait, between 700 px and `--split`. */
const TABLET = { width: 800, height: 1000 } as const;
const COMPACT = { width: 1180, height: 820 } as const;
const LARGE = { width: 1920, height: 1080 } as const;
const THEMES: readonly ThemeName[] = ["light", "dark"];

/** The heading is 18 px bold, its row is at least 32 px high and starts its section. */
async function expectHeadingRow(page: Page, patient: PatientTabPage, name: RegExp): Promise<void> {
  const heading = page.getByRole("heading", { level: 2, name });
  await expect(heading).toBeVisible();
  await expect(heading).toHaveCSS("font-size", "18px");
  await expect(heading).toHaveCSS("font-weight", "700");
  const row = await heading.locator("xpath=..").boundingBox();
  expect(row?.height ?? 0).toBeGreaterThanOrEqual(31.5);
  const section = await patient.card(name).boundingBox();
  expect(Math.abs((row?.y ?? 0) - (section?.y ?? 0))).toBeLessThanOrEqual(1);
}

/** Whether the document itself scrolls (it never does in the run screen, MX-28). */
async function documentScrolls(page: Page): Promise<boolean> {
  return page.evaluate(
    () => document.documentElement.scrollHeight > document.documentElement.clientHeight,
  );
}

/** Opens "Change rhythm" and "Advanced", the two disclosures of the rhythm column. */
async function openBoth(patient: PatientTabPage): Promise<void> {
  await patient.openRhythms();
  await patient.openAdvanced();
}

/** The smallest height among the visible buttons of a locator, in CSS pixels. */
async function smallestHeight(buttons: Locator): Promise<number> {
  const heights = await buttons.evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect().height),
  );
  return Math.min(...heights);
}

/** The box of a locator that is on the page. */
async function boxOf(locator: Locator): Promise<ChannelBox> {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error("The element has no box");
  }
  return { key: "", ...box };
}

/** The six channels of the desk by key, each of them in a box (MX-40). */
interface DeskBoxes {
  readonly hr: ChannelBox;
  readonly spo2: ChannelBox;
  readonly bp: ChannelBox;
  readonly etco2: ChannelBox;
  readonly rr: ChannelBox;
  readonly temperature: ChannelBox;
}

/** The boxes of the six channels, or an error when one is missing. */
async function deskBoxes(patient: PatientTabPage): Promise<DeskBoxes> {
  const boxes = await patient.channelBoxes();
  const find = (key: string): ChannelBox => {
    const found = boxes.find((box) => box.key === key);
    if (found === undefined) {
      throw new Error(`The channel ${key} has no box`);
    }
    return found;
  };
  return {
    hr: find("hr"),
    spo2: find("spo2"),
    bp: find("bp"),
    etco2: find("etco2"),
    rr: find("rr"),
    temperature: find("temperature"),
  };
}

/** The six channels stand in one row, as high as each other, in this order without overlap (MX-46). */
function expectOneRow(boxes: DeskBoxes): void {
  const row = [boxes.hr, boxes.spo2, boxes.bp, boxes.etco2, boxes.rr, boxes.temperature];
  for (const box of row) {
    expect(Math.abs(box.y - boxes.hr.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.height - boxes.hr.height)).toBeLessThanOrEqual(1);
  }
  for (const [left, right] of [
    [boxes.hr, boxes.spo2],
    [boxes.spo2, boxes.bp],
    [boxes.bp, boxes.etco2],
    [boxes.etco2, boxes.rr],
    [boxes.rr, boxes.temperature],
  ] as const) {
    expect(right.x).toBeGreaterThanOrEqual(left.x + left.width - 0.5);
  }
}

/** NIBP is twice as wide as a single channel, which are all alike (MX-46, MX-51). */
function expectTkTwiceAsWide(boxes: DeskBoxes): void {
  expect(boxes.bp.width / boxes.hr.width).toBeCloseTo(2, 1);
  expect(boxes.spo2.width).toBeCloseTo(boxes.hr.width, 0);
  expect(boxes.temperature.width).toBeCloseTo(boxes.hr.width, 0);
}

/** Lets the server tick once and reads the forced-measurement flag it has published. */
async function tickedForced(
  serverControl: ServerControl,
  session: TestSession,
): Promise<boolean | undefined> {
  await serverControl.advanceClock(PATIENT_TICK_MS);
  return session.instructor.snapshot()?.flags.forceMeasurable;
}

const VF_COARSE = "Ventricular fibrillation (coarse)";
const SINUS = "Sinus rhythm";

/**
 * Lets the server tick once and reads the SpO2 it has published. A tick that comes before the
 * server has read the command the page just sent publishes the old value (the message is still on
 * its way, which happens when the machine is busy), so a caller polls this instead of ticking once.
 */
async function tickedSpo2(
  serverControl: ServerControl,
  session: TestSession,
): Promise<number | null | undefined> {
  await serverControl.advanceClock(PATIENT_TICK_MS);
  return session.instructor.snapshot()?.vitals.spo2;
}

/** Lets the server tick once and reads the id of the rhythm it has published. */
async function tickedRhythm(
  serverControl: ServerControl,
  session: TestSession,
): Promise<string | undefined> {
  await serverControl.advanceClock(PATIENT_TICK_MS);
  return session.instructor.snapshot()?.rhythm.id;
}

/** Lets the server tick once and reads the ECG pathology it has published. */
async function tickedPathology(
  serverControl: ServerControl,
  session: TestSession,
): Promise<Partial<EcgPathology>> {
  await serverControl.advanceClock(PATIENT_TICK_MS);
  return session.instructor.snapshot()?.ecgPathology ?? {};
}

/** Arms sinus 80/min as the outcome of the next shock through the test instructor. */
async function armSinus(session: TestSession): Promise<void> {
  await session.instructor.command({
    type: "setNextShockOutcome",
    outcome: { kind: "rhythm", rhythmId: RhythmIdSchema.parse("sinus"), rateBpm: 80 },
  });
}

test.describe("rhythm and vital signs of the run screen", () => {
  test("DV-03 DV-04 the acceptance journey", async ({ page, session, serverControl }) => {
    await session.instructor.command({ type: "startRun" });
    await attachEverything(session.instructor);

    // Install a controllable page clock before the join so coalesce can runFor.
    await page.clock.install({ time: PAGE_START_MS });
    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.rhythmCard().getByText("Sinus rhythm", { exact: true })).toBeVisible();

    await patient.selectRhythm(VF_COARSE);
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect(patient.perfusionNo()).toBeVisible();
    await expect(patient.rhythmCard().getByText(VF_COARSE, { exact: true })).toBeVisible();

    // PC-06: the rhythm brought its default vitals, so SpO2 is 0 until Sinus brings Normal back.
    await patient.selectRhythm(SINUS);
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect(patient.perfusionYes()).toBeVisible();
    // "Deepen shock" starts a trend over the 30 s change time.
    await patient.setChangeTime("30 s");
    await patient.openDeskAdvanced();
    await patient.shockButton("deepen").click();
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect(page.getByText(/→ .+ in /u).first()).toBeVisible();

    // Finish the 30 s trend.
    await serverControl.advanceClock(30_000);
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect
      .poll(() => session.instructor.snapshot()?.vitals.spo2, { timeout: 5_000 })
      .toEqual(expect.any(Number));
    const spo2Before = session.instructor.snapshot()?.vitals.spo2;
    if (typeof spo2Before !== "number") {
      throw new Error("expected a numeric SpO2 before stepping");
    }
    await patient.setChangeTime("Immediate");
    await patient.spo2Decrease().click();
    await patient.spo2Decrease().click();
    await patient.spo2Decrease().click();
    await expect(patient.valueButton("SpO2")).toHaveText(String(spo2Before - 3));
    await page.clock.runFor(400);
    await serverControl.advanceClock(PATIENT_TICK_MS);
    expect(session.instructor.snapshot()?.vitals.spo2).toBe(spo2Before - 3);

    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    await new MonitorL15Page(devicePage).open(session.sessionCode);

    // Everything is on the patient (attachEverything): the switch takes the probe off and puts it on again.
    await patient.sensor("spo2").click();
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect.poll(() => session.instructor.snapshot()?.attachments.spo2Probe).toBe(false);
    await patient.sensor("spo2").click();
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect.poll(() => session.instructor.snapshot()?.attachments.spo2Probe).toBe(true);

    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await devices.battery1().selectOption({ label: "5 % · almost empty" });
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await devices.mains().click();
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect(devices.controlledRow()).toBeVisible();

    await session.instructor.command({ type: "setNextAnalysisOverride", decision: "shock" });
    expect(session.instructor.eventsOfType("setNextAnalysisOverride")).toHaveLength(1);

    await devicePage.close();
  });

  test("SO-08 the run screen has no WCAG 2.2 AA violations full and compact, armed and not", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    await page.setViewportSize(COMPACT);
    await panel.open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.rhythmCard().getByText("Sinus rhythm", { exact: true })).toBeVisible();
    await expectNoAxeViolations(page);

    // MX-30 MX-32: the same with both disclosures open, and with the dialog of all rhythms.
    await openBoth(patient);
    await expectNoAxeViolations(page);
    await page.setViewportSize(LARGE);
    await expectNoAxeViolations(page);

    // SO-08: the same with an outcome armed, with its preview and the cancel link.
    await armSinus(session);
    await expect(patient.nextShockPreview()).toBeVisible();
    await expectNoAxeViolations(page);
    await page.setViewportSize(COMPACT);
    await expectNoAxeViolations(page);
  });

  test("PC-06 choosing a rhythm applies its default vitals: Sinus with a low SpO2, then VF coarse zeroes them, then Sinus brings Normal back", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await session.instructor.command({
      type: "setVitals",
      vitals: { spo2: 85 },
      transitionMs: 0,
    });
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.valueButton("SpO2")).toHaveText("85");
    await expect(patient.perfusionYes()).toBeVisible();

    await patient.selectRhythm(VF_COARSE);
    await expect.poll(() => tickedRhythm(serverControl, session)).toBe("vf-coarse");
    await expect(patient.perfusionNo()).toBeVisible();
    await expect(patient.valueButton("EtCO2")).toHaveText("0");
    await expect(patient.valueButton("RR")).toHaveText("0");
    expect(session.instructor.snapshot()?.vitals).toMatchObject({ etco2: 0, rr: 0 });

    await patient.selectRhythm(SINUS);
    await expect.poll(() => tickedRhythm(serverControl, session)).toBe("sinus");
    await expect(patient.perfusionYes()).toBeVisible();
    await expect(patient.valueButton("SpO2")).toHaveText("98");
    await expect(patient.valueButton("EtCO2")).toHaveText("38");
    await expect(patient.valueButton("RR")).toHaveText("16");
    expect(session.instructor.snapshot()?.vitals).toMatchObject({
      spo2: 98,
      etco2: 38,
      rr: 16,
      hr: 80,
    });
  });

  test("MX-28 MX-29 at 1180 x 820 the rhythm column is 300 px wide at the left, the vitals are right of it and nothing but the columns scrolls", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.setViewportSize(COMPACT);
    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.perfusionYes()).toBeVisible();

    const card = await patient.rhythmCard().boundingBox();
    const toggle = await patient.rhythmsToggle().boundingBox();
    const vitals = await patient.card(/^(Vital signs|Vitální funkce)$/u).boundingBox();
    if (card === null || toggle === null || vitals === null) {
      throw new Error("a block has no box");
    }
    expect(card.width).toBeCloseTo(300, 0);
    // The button sits inside the 1 px border of its bar.
    expect(toggle.width).toBeCloseTo(298, 0);
    expect(Math.abs(toggle.x - card.x - 1)).toBeLessThanOrEqual(1);
    expect(toggle.y).toBeGreaterThan(card.y + card.height);
    expect(vitals.x).toBeGreaterThan(card.x + card.width - 1);
    expect(await documentScrolls(page)).toBe(false);
    // The rhythm card is a raised card of the tab; "Change rhythm" and "Advanced" start collapsed.
    await expect(patient.rhythmsToggle()).toHaveAttribute("aria-expanded", "false");
    await expect(patient.advancedToggle()).toHaveAttribute("aria-expanded", "false");
    await expect(patient.stability("Stable")).toBeVisible();
    await expect(page.getByText("State", { exact: true })).toBeVisible();
  });

  test("MX-28 at 1920 x 1080 the rhythm column is 360 px wide and the vitals fill the rest", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.setViewportSize(LARGE);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.perfusionYes()).toBeVisible();

    const card = await patient.rhythmCard().boundingBox();
    const vitals = await patient.card(/^(Vital signs|Vitální funkce)$/u).boundingBox();
    if (card === null || vitals === null) {
      throw new Error("a block has no box");
    }
    expect(card.width).toBeCloseTo(360, 0);
    expect(vitals.x).toBeGreaterThan(card.x + card.width - 1);
    expect(vitals.x + vitals.width).toBeGreaterThan(LARGE.width / 2);
    expect(await documentScrolls(page)).toBe(false);
  });

  for (const size of [PHONE, TABLET, COMPACT, LARGE] as const) {
    test(`MX-28 MX-30 MX-32 at ${String(size.width)} x ${String(size.height)} the document does not scroll with both disclosures open, the rhythm tiles and the Pacing row are at least 44 px`, async ({
      page,
      session,
    }) => {
      await session.instructor.command({ type: "startRun" });
      await page.setViewportSize(size);
      const panel = new ControlPanelPage(page);
      await panel.open(session.sessionId, session.instructorToken);
      const patient = new PatientTabPage(page);
      await patient.showScreen();
      await expect(patient.perfusionYes()).toBeVisible();

      await openBoth(patient);

      const quick = page.getByRole("group", { name: /^(Change rhythm|Změnit rytmus)$/u });
      await expect(quick.getByRole("button")).toHaveCount(7);
      expect(await smallestHeight(quick.getByRole("button"))).toBeGreaterThanOrEqual(43.5);
      expect(await smallestHeight(patient.pacingRow())).toBeGreaterThanOrEqual(43.5);
      expect(await documentScrolls(page)).toBe(false);
      // The tiles stand in two columns beside the rhythm column and in three across a tablet.
      const tiles = await quick
        .getByRole("button")
        .evaluateAll((nodes) =>
          nodes.slice(0, -1).map((node) => Math.round(node.getBoundingClientRect().x)),
        );
      const columns = new Set(tiles).size;
      expect(columns).toBe(size.width === TABLET.width ? 3 : 2);
    });
  }

  test("MX-28 at 800 x 1000 the card is the left half with Change rhythm and Advanced in one row beside it and the opened content below across the width", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.setViewportSize(TABLET);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.perfusionYes()).toBeVisible();
    await openBoth(patient);

    const card = await patient.rhythmCard().boundingBox();
    const change = await patient.rhythmsToggle().boundingBox();
    const advanced = await patient.advancedToggle().boundingBox();
    const quick = await page
      .getByRole("group", { name: /^(Change rhythm|Změnit rytmus)$/u })
      .boundingBox();
    const next = await patient.card(/^(After the next shock|Po dalším výboji)$/u).boundingBox();
    if (card === null || change === null || advanced === null || quick === null || next === null) {
      throw new Error("a block has no box");
    }
    expect(Math.abs(change.y - card.y)).toBeLessThanOrEqual(1);
    expect(
      Math.abs(advanced.y + advanced.height / 2 - (change.y + change.height / 2)),
    ).toBeLessThan(40);
    expect(change.x).toBeGreaterThan(card.x + card.width - 1);
    expect(advanced.x).toBeGreaterThan(change.x + change.width - 1);
    expect(card.width).toBeGreaterThan(300);
    expect(quick.y).toBeGreaterThan(card.y + card.height - 1);
    expect(quick.width).toBeGreaterThan(card.width * 1.5);
    expect(next.y).toBeGreaterThan(quick.y + quick.height - 1);
    expect(next.width).toBeGreaterThan(card.width * 1.5);
  });

  test("MX-28 MX-30 MX-32 at 390 x 844 the rhythm card has the buttons Change and Advanced and the opened content stands under the card", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.perfusionYes()).toBeVisible();

    const change = patient.rhythmCard().getByRole("button", { name: "Change" });
    await expect(change).toBeVisible();
    await expect(patient.rhythmsToggle()).toHaveCount(1);
    await expect(page.getByRole("button", { name: /^Change rhythm/u })).toHaveCount(0);
    await change.click();
    await expect(change).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("group", { name: "Change rhythm" })).toBeVisible();
    await expect(patient.advancedToggle()).toHaveAttribute("aria-expanded", "false");
    // "Advanced" stands in the card, at the end of the state row.
    const card = await boxOf(patient.rhythmCard());
    const advanced = await boxOf(patient.advancedToggle());
    const state = await boxOf(patient.stability("Stable"));
    expect(advanced.y).toBeGreaterThanOrEqual(card.y);
    expect(advanced.y + advanced.height).toBeLessThanOrEqual(card.y + card.height);
    expect(Math.abs(advanced.y - state.y)).toBeLessThan(40);
    await patient.advancedToggle().click();
    await expect(patient.advancedToggle()).toHaveAttribute("aria-expanded", "true");
    expect(await documentScrolls(page)).toBe(false);
  });

  test("MX-28 at 1180 x 820 the rhythm column scrolls by itself when both disclosures are open", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.perfusionYes()).toBeVisible();
    await openBoth(patient);

    // The nearest ancestor of the card that scrolls is the column itself (MX-28).
    const scrolls = await patient.rhythmCard().evaluate((card) => {
      let element = card.parentElement;
      while (element !== null && getComputedStyle(element).overflowY !== "auto") {
        element = element.parentElement;
      }
      return element === null
        ? undefined
        : {
            scrollable: element.scrollHeight > element.clientHeight,
            isContent: element.getAttribute("data-region") === "content",
          };
    });
    expect(scrolls).toEqual({ scrollable: true, isContent: false });
    await patient.pacingRow().scrollIntoViewIfNeeded();
    await expect(patient.pacingRow()).toBeInViewport({ ratio: 1 });
    const dock = await new ControlPanelPage(page).dock().boundingBox();
    const row = await patient.pacingRow().boundingBox();
    expect((row?.y ?? 0) + (row?.height ?? 0)).toBeLessThanOrEqual(dock?.y ?? 0);
    expect(await documentScrolls(page)).toBe(false);
  });

  test("the heading row of Vital signs is 18 px bold and at least 32 px high", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.setViewportSize(LARGE);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.perfusionYes()).toBeVisible();
    await expectHeadingRow(page, patient, /^(Vital signs|Vitální funkce)$/u);
  });

  test("MX-30 MX-31 the quick rhythms are tiles with the rate range and All rhythms is a dialog of grouped tiles", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    await page.setViewportSize(COMPACT);
    await panel.open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await patient.openRhythms();
    await expect(patient.rhythmButton(SINUS)).toContainText("pulse · 60–100/min");
    await expect(patient.rhythmButton(SINUS)).toHaveAttribute("aria-pressed", "true");
    await expect(patient.rhythmButton(VF_COARSE)).toContainText("no pulse");
    await expect(patient.rhythmButton(VF_COARSE).getByText("no pulse")).toHaveCSS(
      "color",
      "rgb(179, 38, 30)",
    );
    await patient.allRhythmsButton().click();
    const sheet = patient.allRhythmsDialog();
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("heading", { name: "Sinus" })).toBeVisible();
    await expect(sheet.getByRole("heading", { name: "Without output" })).toBeVisible();
    await expect(sheet.getByRole("spinbutton")).toHaveCount(0);
    await expectNoAxeViolations(page);
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
  });

  test("MX-31 CR-05 the All rhythms dialog covers the dock, closes with a click outside and applies a tile with its default rate", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    await page.setViewportSize(COMPACT);
    await panel.open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await patient.openRhythms();
    await patient.allRhythmsButton().click();
    const sheet = patient.allRhythmsDialog();
    await expect(sheet).toBeVisible();
    await expect(panel.dock()).toHaveAttribute("inert", "");
    await page.mouse.click(4, 4);
    await expect(sheet).toBeHidden();
    await patient.applyFromAllRhythms(/^Asystole/u);
    await expect.poll(() => tickedRhythm(serverControl, session)).toBe("asystole");
    await expect(patient.perfusionNo()).toBeVisible();
  });

  test("MX-39 MD-05 a custom change time is chosen in the select, sent, shown with a pencil, survives a reload and passes axe", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await attachEverything(session.instructor);
    await page.clock.install({ time: PAGE_START_MS });
    const panel = new ControlPanelPage(page);
    await page.setViewportSize(COMPACT);
    await panel.open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await patient.setChangeTime("Custom…");
    const dialog = patient.customChangeDialog();
    await expect(dialog).toBeVisible();
    await expectNoAxeViolations(page);
    await dialog
      .getByRole("group", { name: "min" })
      .getByRole("button", { name: "Increase" })
      .click();
    await dialog
      .getByRole("group", { name: "s" })
      .getByRole("button", { name: "Increase" })
      .click();
    await dialog.getByRole("button", { name: "OK" }).click();
    await expect(dialog).toBeHidden();
    await expect(patient.changeTimeShown()).toHaveText("1:05 ✎");

    await patient.openDeskAdvanced();
    await patient.shockButton("deepen").click();
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect(page.getByText(/→ .+ in (1:05|1:0[0-4])/u).first()).toBeVisible();

    await page.reload();
    await patient.showScreen();
    await expect(patient.changeTimeShown()).toHaveText("1:05 ✎");
  });

  test("MX-40 MX-32 SO-08 shows six channels with 44 px value buttons and − / +, and the armed outcome in Advanced does not push them out", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    // SO-08: the control with an armed outcome and its preview must not push the channels out.
    await patient.openAdvanced();
    await armSinus(session);
    await expect(patient.nextShockPreview()).toBeVisible();
    const channels = page.locator('[role="group"][data-key]');
    await expect(channels).toHaveCount(6);
    const sizes = await channels.evaluateAll((nodes) =>
      nodes.map((node) =>
        // The switch and the sliders icon have sizes of their own (MX-03, MX-67); the value and − / + are 44 px.
        [...node.querySelectorAll("button:not([role='switch']):not([aria-label^='Advanced'])")].map(
          (button) => {
            const rect = button.getBoundingClientRect();
            return { width: rect.width, height: rect.height };
          },
        ),
      ),
    );
    for (const buttons of sizes) {
      expect(buttons.length).toBeGreaterThanOrEqual(3);
      // The value button and the −/+ buttons are at least 44 px high and wide (--control-md).
      for (const button of buttons) {
        expect(button.height).toBeGreaterThanOrEqual(43.5);
        expect(button.width).toBeGreaterThanOrEqual(43.5);
      }
    }
    expect(await documentScrolls(page)).toBe(false);
  });

  test("MX-117 MX-118 on the real server a 30 s change moves the fader with the patient while the marker stands at the target, the fill is in the warn tone, and both return to normal when it ends", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await attachEverything(session.instructor);
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.perfusionYes()).toBeVisible();
    const hr = patient.slider("HR /min");
    const start = Number(await hr.getAttribute("aria-valuenow"));
    expect(start).toBeLessThan(140);
    await expect(patient.faderTarget("HR")).toHaveCount(0);

    await session.instructor.command({
      type: "setVitals",
      vitals: { hr: 140 },
      transitionMs: 30_000,
    });
    await expect
      .poll(async () => {
        await serverControl.advanceClock(PATIENT_TICK_MS);
        return patient.faderTarget("HR").count();
      })
      .toBe(1);
    // The marker stands at the target, 140 of 300; the note says where the change ends.
    expect(await patient.faderTargetFraction("HR /min")).toBeCloseTo(140 / 300, 3);
    await expect(patient.channel("HR").getByText(/^→ 140 in /u)).toBeVisible();
    await expect(hr).toHaveAttribute("aria-valuetext", /, target 140$/u);

    // Two samples 5 s of patient time apart: the fill and the handle have risen towards the marker.
    const first = await patient.faderFraction("HR /min");
    const firstValue = Number(await hr.getAttribute("aria-valuenow"));
    await serverControl.advanceClock(5_000);
    await expect.poll(() => patient.faderFraction("HR /min")).toBeGreaterThan(first);
    const second = await patient.faderFraction("HR /min");
    const secondValue = Number(await hr.getAttribute("aria-valuenow"));
    expect(secondValue).toBeGreaterThan(firstValue);
    expect(second).toBeLessThan(140 / 300);
    expect(await patient.faderTargetFraction("HR /min")).toBeCloseTo(140 / 300, 3);
    // The value on the button is the value of the patient now, not the target.
    await expect(patient.valueButton("HR")).toHaveText(String(secondValue));
    // The fill is glided by the transition of the snapshot interval, and in the warn tone.
    await expect(hr.locator(":scope > div > div").first()).toHaveCSS(
      "transition-duration",
      "0.25s, 0.25s",
    );
    const fill = await hr
      .locator(":scope > div > div")
      .first()
      .evaluate((element) => getComputedStyle(element).backgroundColor);
    const warn = await page.evaluate((): string => {
      const probe = document.createElement("span");
      probe.style.color = "var(--color-warn)";
      document.body.append(probe);
      const colour = getComputedStyle(probe).color;
      probe.remove();
      return colour;
    });
    expect(fill).toBe(warn);

    // The change ends: the fader stands at the target, the marker goes and the fill is ink again.
    await expect
      .poll(async () => {
        await serverControl.advanceClock(10_000);
        return patient.faderTarget("HR").count();
      })
      .toBe(0);
    await expect(hr).toHaveAttribute("aria-valuenow", "140");
    await expect(hr).toHaveAttribute("aria-valuetext", "140 /min");
    expect(await patient.faderFraction("HR /min")).toBeCloseTo(140 / 300, 3);
  });

  test("MX-42 warns above the range of the rhythm and does not limit the value", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await attachEverything(session.instructor);
    await session.instructor.command({
      type: "setVitals",
      vitals: { hr: 124 },
      transitionMs: 0,
    });
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.valueButton("HR")).toHaveText("124");
    await expect(patient.channel("HR")).toContainText("above the rhythm range (max 100)");
  });

  test("MX-43 CF-11 two SpO2 presses within 100 ms send one setVitals; a press in flight keeps the later target", async ({
    page,
    session,
    serverControl,
  }) => {
    const tap = await DeviceSocketTap.install(page);
    await session.instructor.command({ type: "startRun" });
    await page.clock.install({ time: PAGE_START_MS });
    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.rhythmCard().getByText("Sinus rhythm", { exact: true })).toBeVisible();
    await expect
      .poll(() => session.instructor.snapshot()?.vitals.spo2, { timeout: 10_000 })
      .toEqual(expect.any(Number));
    const before = session.instructor.snapshot()?.vitals.spo2;
    if (typeof before !== "number") {
      throw new Error("expected SpO2");
    }
    await patient.setChangeTime("Immediate");
    // SpO2 starts at 100; drop it so "+" is enabled for the CF-11 presses.
    await patient.spo2Decrease().click();
    await patient.spo2Decrease().click();
    await patient.spo2Decrease().click();
    await patient.spo2Decrease().click();
    await patient.spo2Decrease().click();
    await page.clock.runFor(400);
    await serverControl.advanceClock(PATIENT_TICK_MS);
    const base = before - 5;
    await expect.poll(() => session.instructor.snapshot()?.vitals.spo2).toBe(base);
    const setVitalsBeforePair = tap.timesSent("setVitals");
    await patient.spo2Increase().click();
    await page.clock.runFor(100);
    await patient.spo2Increase().click();
    await expect(patient.valueButton("SpO2")).toHaveText(String(base + 2));
    await page.clock.runFor(400);
    await expect.poll(() => tap.timesSent("setVitals")).toBe(setVitalsBeforePair + 1);
    await expect.poll(() => tickedSpo2(serverControl, session)).toBe(base + 2);
    // Start one send, then press again before its echo so the later target must survive.
    const setVitalsBeforeInFlight = tap.timesSent("setVitals");
    await patient.spo2Increase().click();
    await page.clock.runFor(400);
    await expect.poll(() => tap.timesSent("setVitals")).toBe(setVitalsBeforeInFlight + 1);
    await patient.spo2Increase().click();
    await expect(patient.valueButton("SpO2")).toHaveText(String(base + 4));
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect(patient.valueButton("SpO2")).toHaveText(String(base + 4));
    await page.clock.runFor(400);
    await expect.poll(() => tap.timesSent("setVitals")).toBe(setVitalsBeforeInFlight + 2);
    await expect.poll(() => tickedSpo2(serverControl, session)).toBe(base + 4);
  });

  test("MX-42 MX-45 VO-03 forcing makes the channels and the monitor show SpO2 and Back to automatic takes it away; VF offers nothing", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await attachEverything(session.instructor);
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode);
    await device.boot();
    await startMonitoring(session.instructor);
    await session.instructor.command({
      type: "setVitals",
      vitals: { systolic: 40, diastolic: 20 },
      transitionMs: 0,
    });
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await device.advance(VALUES_SETTLE_MS);

    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    const spo2 = patient.channel("SpO2");
    const nibp = patient.channel("NIBP");
    await expect(spo2).toContainText("not measurable");
    await expect(patient.forceButton(spo2)).toBeVisible();
    await expect(patient.forceButton(nibp)).toBeVisible();
    await expect(device.area("spo2")).not.toContainText("98");

    await patient.forceButton(spo2).click();
    await expect.poll(() => tickedForced(serverControl, session)).toBe(true);
    await expect(spo2.getByText("forced")).toBeVisible();
    await expect(nibp.getByText("forced")).toBeVisible();
    await expect(patient.valueButton("SpO2")).toHaveText("98");
    await expect(patient.valueButton("NIBP")).toHaveText("40/20");
    await device.advance(12_000);
    await expect(device.area("spo2")).toContainText("98");

    await patient.openDeskAdvanced();
    await patient.automaticButton().click();
    await expect.poll(() => tickedForced(serverControl, session)).toBe(false);
    await expect(spo2).toContainText("not measurable");
    await expect(patient.forceButton(spo2)).toBeVisible();
    await device.advance(12_000);
    await expect(device.area("spo2")).not.toContainText("98");

    await session.instructor.command({ type: "setRhythm", rhythmId: RhythmIdSchema.parse("vf") });
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect(patient.perfusionNo()).toBeVisible();
    await expect(patient.forceButton(spo2)).toHaveCount(0);
    await expect(patient.forceButton(nibp)).toHaveCount(0);
    await expect(
      session.instructor.command({ type: "setFlags", flags: { forceMeasurable: true } }),
    ).rejects.toThrow(/conflict/u);
    await devicePage.close();
  });

  test("US-01 Unstable and Stable set the vitals of ROSC and Normal and keep the rhythm and the heart rate", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await session.instructor.command({
      type: "setRhythm",
      rhythmId: RhythmIdSchema.parse("sinus-tachycardia"),
      rateBpm: 120,
    });
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await patient.setChangeTime("Immediate");

    await patient.stability("Unstable").click();
    await expect
      .poll(async () => {
        await serverControl.advanceClock(PATIENT_TICK_MS);
        return session.instructor.snapshot()?.vitals;
      })
      .toMatchObject({ hr: 120, spo2: 92, systolic: 90, diastolic: 60, etco2: 35, rr: 20 });
    expect(session.instructor.snapshot()?.rhythm).toMatchObject({
      id: "sinus-tachycardia",
      rateBpm: 120,
    });
    await expect(patient.stability("Stable")).toBeEnabled();

    await patient.stability("Stable").click();
    await expect
      .poll(async () => {
        await serverControl.advanceClock(PATIENT_TICK_MS);
        return session.instructor.snapshot()?.vitals;
      })
      .toMatchObject({ hr: 120, spo2: 98, systolic: 120, diastolic: 80, etco2: 38, rr: 16 });
    expect(session.instructor.snapshot()?.rhythm.id).toBe("sinus-tachycardia");
    await expectNoAxeViolations(page);
  });

  test("MX-42 MX-45 VO-03 forcing shows 'forced' on SpO2 and NIBP, offers Back to automatic in Advanced and the six channels stay inside the content", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await attachEverything(session.instructor);
    await session.instructor.command({
      type: "setVitals",
      vitals: { systolic: 40, diastolic: 20 },
      transitionMs: 0,
    });
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    const channels = page.locator('[role="group"][data-key]');
    await expect(channels).toHaveCount(6);
    await patient.forceButton(patient.channel("SpO2")).click();
    await expect.poll(() => tickedForced(serverControl, session)).toBe(true);
    await expect(patient.channel("NIBP").getByText("forced")).toBeVisible();
    await expect(patient.channel("SpO2").getByText("forced")).toBeVisible();
    await patient.openDeskAdvanced();
    await expect(patient.automaticButton()).toBeVisible();
    await expect(channels).toHaveCount(6);
    await expectNoAxeViolations(page);
    expect(await documentScrolls(page)).toBe(false);
  });

  test("MX-32 Advanced starts collapsed and opens to the next shock, the ischemia and the Pacing row in this order, inside the rhythm column", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.perfusionYes()).toBeVisible();
    await expect(patient.nextShockSelect()).toHaveCount(0);
    await expect(patient.ischemiaSection()).toHaveCount(0);
    await expect(patient.pacingRow()).toHaveCount(0);

    await patient.openAdvanced();

    const card = await patient.rhythmCard().boundingBox();
    const next = await patient.nextShockSelect().boundingBox();
    const ischemia = await patient.ischemiaPattern().boundingBox();
    const row = await patient.pacingRow().boundingBox();
    if (card === null || next === null || ischemia === null || row === null) {
      throw new Error("a control has no box");
    }
    expect(next.y).toBeGreaterThan(card.y + card.height);
    expect(ischemia.y).toBeGreaterThan(next.y + next.height);
    expect(row.y).toBeGreaterThan(ischemia.y + ischemia.height);
    for (const box of [next, ischemia, row]) {
      expect(box.x).toBeGreaterThanOrEqual(card.x - 1);
      expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width + 1);
    }
    expect(await documentScrolls(page)).toBe(false);
  });

  test("MX-36 not joined: every control of the rhythm column is disabled and the disclosures still open and close", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await openBoth(patient);
    await expect(patient.stability("Stable")).toBeEnabled();

    await page.context().setOffline(true);
    await expect(page.getByText("Connection lost – reconnecting…")).toBeVisible();
    await expect(patient.stability("Stable")).toBeDisabled();
    await expect(patient.rhythmButton(VF_COARSE)).toBeDisabled();
    await expect(patient.allRhythmsButton()).toBeDisabled();
    await expect(patient.nextShockSelect()).toBeDisabled();
    await expect(patient.ischemiaPattern()).toBeDisabled();
    await patient.rhythmsToggle().click();
    await expect(patient.rhythmsToggle()).toHaveAttribute("aria-expanded", "false");
    await patient.advancedToggle().click();
    await expect(patient.advancedToggle()).toHaveAttribute("aria-expanded", "false");
  });

  test("IC-02 IC-03 IC-04 IC-05 MX-32 the block in Advanced sets stemiInferiorRca at 3.0 mm in the stage evolved and shows it after the snapshot", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.clock.install({ time: PAGE_START_MS });
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.perfusionYes()).toBeVisible();

    await patient.openAdvanced();
    await expect(patient.ischemiaPattern()).toHaveValue("none");
    await patient.ischemiaPattern().selectOption({ label: "STEMI inferior – RCA" });
    await expect
      .poll(() => tickedPathology(serverControl, session))
      .toMatchObject({ preset: "stemiInferiorRca", stMm: 2, stage: "acute" });
    await expect(patient.ischemiaStValue()).toHaveAccessibleName("ST elevation (III)");

    const increase = patient.ischemiaStValue().getByRole("button", { name: "Increase" });
    await increase.click();
    await increase.click();
    await expect(
      patient.ischemiaStValue().getByRole("button", { name: "Value 3.0 mm" }),
    ).toBeVisible();
    await page.clock.runFor(400);
    await expect
      .poll(() => tickedPathology(serverControl, session))
      .toMatchObject({ preset: "stemiInferiorRca", stMm: 3, stage: "acute" });

    await patient.ischemiaStage().selectOption({ label: "Evolved (Q, T inversion)" });
    await expect
      .poll(() => tickedPathology(serverControl, session))
      .toMatchObject({ preset: "stemiInferiorRca", stMm: 3, stage: "evolved" });
    await expect(patient.ischemiaStage()).toHaveValue("evolved");
    await expect(patient.ischemiaPattern()).toHaveValue("stemiInferiorRca");
  });

  test("IC-06 MX-32 the block says the pathology is not shown with a ventricular rhythm and stops saying it with sinus", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await session.instructor.command({
      type: "setEcgPathology",
      preset: "wellensA",
      stMm: null,
      stage: null,
    });
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await patient.openAdvanced();
    await expect(patient.ischemiaPattern()).toHaveValue("wellensA");
    await expect(
      patient.ischemiaSection().getByText("Not shown with the current rhythm."),
    ).toBeHidden();

    await patient.selectRhythm(VF_COARSE);
    await expect.poll(() => tickedRhythm(serverControl, session)).toBe("vf-coarse");
    await expect(
      patient.ischemiaSection().getByText("Not shown with the current rhythm."),
    ).toBeVisible();

    await patient.selectRhythm(SINUS);
    await expect.poll(() => tickedRhythm(serverControl, session)).toBe("sinus");
    await expect(
      patient.ischemiaSection().getByText("Not shown with the current rhythm."),
    ).toBeHidden();
  });

  test("MX-32 the ischemia block has no WCAG 2.2 AA violations in Advanced, full and compact", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await session.instructor.command({
      type: "setEcgPathology",
      preset: "stemiProximalLad",
      stMm: 4.5,
      stage: "acute",
    });
    await session.instructor.command({
      type: "setRhythm",
      rhythmId: RhythmIdSchema.parse("vf-coarse"),
    });
    await serverControl.advanceClock(PATIENT_TICK_MS);
    const panel = new ControlPanelPage(page);
    await page.setViewportSize(COMPACT);
    await panel.open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.perfusionNo()).toBeVisible();
    await expectNoAxeViolations(page);

    await patient.openAdvanced();
    await expect(patient.ischemiaStage()).toBeVisible();
    await expect(
      patient.ischemiaSection().getByText("Not shown with the current rhythm."),
    ).toBeVisible();
    await expectNoAxeViolations(page);

    await page.setViewportSize({ width: 1000, height: 820 });
    await expect(patient.ischemiaStage()).toBeVisible();
    await expectNoAxeViolations(page);

    await patient.advancedToggle().click();
    await expect(patient.ischemiaStage()).toBeHidden();
    await expectNoAxeViolations(page);
  });

  test("MX-43 MX-44 on the real server a fader drag, a − press and the exact entry reach the snapshot", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.clock.install({ time: PAGE_START_MS });
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.perfusionYes()).toBeVisible();
    const slider = patient.slider("SpO2 %");
    const box = await slider.boundingBox();
    if (box === null) {
      throw new Error("The slider has no box");
    }
    const x = box.x + box.width / 2;
    await page.mouse.move(x, box.y + box.height * 0.05);
    await page.mouse.down();
    await page.mouse.move(x, box.y + box.height * 0.5, { steps: 5 });
    await page.mouse.up();
    const dragged = Number(await slider.getAttribute("aria-valuenow"));
    expect(dragged).toBeGreaterThan(30);
    expect(dragged).toBeLessThan(80);
    await expect(patient.valueButton("SpO2")).toHaveText(String(dragged));
    await page.clock.runFor(400);
    await expect.poll(() => tickedSpo2(serverControl, session)).toBe(dragged);

    await patient.spo2Decrease().click();
    await page.clock.runFor(400);
    await expect.poll(() => tickedSpo2(serverControl, session)).toBe(dragged - 1);

    await patient.valueButton("SpO2").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox").fill("93");
    await dialog.getByRole("button", { name: "Apply" }).click();
    await expect.poll(() => tickedSpo2(serverControl, session)).toBe(93);
  });

  test("MX-43 with a change time of 30 s a drag sends nothing until the release, then one command that starts a trend", async ({
    page,
    session,
    serverControl,
  }) => {
    const tap = await DeviceSocketTap.install(page);
    await session.instructor.command({ type: "startRun" });
    await attachEverything(session.instructor);
    await page.clock.install({ time: PAGE_START_MS });
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.perfusionYes()).toBeVisible();
    await patient.setChangeTime("30 s");
    const slider = patient.slider("SpO2 %");
    const box = await slider.boundingBox();
    if (box === null) {
      throw new Error("The slider has no box");
    }
    const x = box.x + box.width / 2;
    const before = tap.timesSent("setVitals");
    await page.mouse.move(x, box.y + box.height * 0.05);
    await page.mouse.down();
    await page.mouse.move(x, box.y + box.height * 0.5, { steps: 5 });
    await page.clock.runFor(1_000);
    expect(tap.timesSent("setVitals")).toBe(before);
    await page.mouse.up();
    await page.clock.runFor(100);
    await expect.poll(() => tap.timesSent("setVitals")).toBe(before + 1);
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect(patient.channel("SpO2").getByText(/^→ \d+ in /u)).toBeVisible();
  });

  test("MX-45 DV-06 the artefact checkboxes of Advanced set the flags on the real server", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await patient.openDeskAdvanced();
    await patient.vitalsCard().getByRole("checkbox", { name: "Patient motion" }).check();
    await expect
      .poll(async () => {
        await serverControl.advanceClock(PATIENT_TICK_MS);
        return session.instructor.snapshot()?.flags.motion;
      })
      .toBe(true);
    await patient.vitalsCard().getByRole("checkbox", { name: "Electrical noise" }).check();
    await expect
      .poll(async () => {
        await serverControl.advanceClock(PATIENT_TICK_MS);
        return session.instructor.snapshot()?.flags.ecgNoise;
      })
      .toBe(true);
    await patient.vitalsCard().getByRole("checkbox", { name: "Patient motion" }).uncheck();
    await expect
      .poll(async () => {
        await serverControl.advanceClock(PATIENT_TICK_MS);
        return session.instructor.snapshot()?.flags.motion;
      })
      .toBe(false);
    await expectNoAxeViolations(page);
  });

  for (const size of [COMPACT, LARGE]) {
    test(`MX-46 MX-51 at ${String(size.width)} x ${String(size.height)} the six channels stand side by side, NIBP is twice as wide, the faders fill the height and neither the page nor the desk scrolls`, async ({
      page,
      session,
    }) => {
      await session.instructor.command({ type: "startRun" });
      await page.setViewportSize(size);
      await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
      const patient = new PatientTabPage(page);
      await patient.showScreen();
      await expect(patient.perfusionYes()).toBeVisible();

      const boxes = await deskBoxes(patient);
      expectOneRow(boxes);
      expectTkTwiceAsWide(boxes);
      const dock = await boxOf(new ControlPanelPage(page).dock());
      expect(boxes.hr.y + boxes.hr.height).toBeLessThanOrEqual(dock.y);
      expect(await documentScrolls(page)).toBe(false);
      expect(await patient.deskScrolls()).toBe(false);
      for (const name of ["HR /min", "SpO2 %", "Systolic mmHg", "Diastolic mmHg", "Temp °C"]) {
        const slider = await boxOf(patient.slider(name));
        expect(slider.height).toBeGreaterThan(size.height === LARGE.height ? 400 : 220);
        expect(slider.width).toBeGreaterThan(30);
      }
      // The − and + of a channel stand side by side at the bottom of its card.
      const minus = await boxOf(patient.channel("HR").getByRole("button", { name: /^Decrease/u }));
      const plus = await boxOf(patient.channel("HR").getByRole("button", { name: /^Increase/u }));
      expect(Math.abs(minus.y - plus.y)).toBeLessThanOrEqual(1);
      expect(plus.x - (minus.x + minus.width)).toBeGreaterThanOrEqual(0);
    });
  }

  test("MX-46 at 1180 x 640 a fader track is at least 80 px high and the vitals section scrolls when the desk is lower", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.setViewportSize({ width: 1180, height: 640 });
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.perfusionYes()).toBeVisible();
    for (const name of ["HR /min", "SpO2 %", "Systolic mmHg", "Temp °C"]) {
      expect((await boxOf(patient.slider(name))).height).toBeGreaterThanOrEqual(80);
    }
    expect(await documentScrolls(page)).toBe(false);
    // With the panel Advanced open on a lower window the channels keep their 80 px and the column scrolls instead.
    await patient.openDeskAdvanced();
    await page.setViewportSize({ width: 1180, height: 560 });
    expect((await boxOf(patient.slider("HR /min"))).height).toBeGreaterThanOrEqual(80);
    expect(await documentScrolls(page)).toBe(false);
    expect(await patient.deskScrolls()).toBe(true);
  });

  for (const size of [
    { width: 820, height: 1180 },
    { width: 1100, height: 820 },
    { width: 1140, height: 820 },
    COMPACT,
    LARGE,
  ]) {
    test(`MX-116 at ${String(size.width)} x ${String(size.height)} − and + of every channel with one fader stand side by side inside the channel`, async ({
      page,
      session,
    }) => {
      await session.instructor.command({ type: "startRun" });
      await page.setViewportSize(size);
      await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
      const patient = new PatientTabPage(page);
      await patient.showScreen();
      await expect(patient.perfusionYes()).toBeVisible();
      for (const name of ["HR", "SpO2", "EtCO2", "RR", "Temp"]) {
        const minus = await boxOf(patient.stepButton(name, "decrease"));
        const plus = await boxOf(patient.stepButton(name, "increase"));
        expect(Math.abs(minus.y - plus.y), `${name}: − and + on one row`).toBeLessThanOrEqual(1);
        expect(plus.x, `${name}: + right of −`).toBeGreaterThanOrEqual(minus.x + minus.width - 0.5);
        const channel = await boxOf(patient.channel(name));
        expect(minus.x, `${name}: − inside the card`).toBeGreaterThanOrEqual(channel.x);
        expect(plus.x + plus.width, `${name}: + inside the card`).toBeLessThanOrEqual(
          channel.x + channel.width,
        );
      }
      expect(await documentScrolls(page)).toBe(false);
    });
  }

  test("MX-46 at 800 x 1000 the channels stand in one row with vertical faders under the rhythm card", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.setViewportSize(TABLET);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.perfusionYes()).toBeVisible();
    const boxes = await deskBoxes(patient);
    expectOneRow(boxes);
    expectTkTwiceAsWide(boxes);
    const card = await boxOf(patient.rhythmCard());
    expect(boxes.hr.y).toBeGreaterThan(card.y + card.height - 1);
    await expect(patient.slider("HR /min")).toHaveAttribute("aria-orientation", "vertical");
    expect((await boxOf(patient.slider("HR /min"))).height).toBeGreaterThan(150);
  });

  test("MX-46 at 390 x 844 each channel is a row with a horizontal slider and NIBP has a line S and a line D", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.perfusionYes()).toBeVisible();
    const sliders = patient.vitalsCard().getByRole("slider");
    await expect(sliders).toHaveCount(7);
    for (const slider of await sliders.all()) {
      await expect(slider).toHaveAttribute("aria-orientation", "horizontal");
      const box = await boxOf(slider);
      expect(box.width).toBeGreaterThan(100);
      expect(box.height).toBeGreaterThanOrEqual(43.5);
    }
    const systolic = await boxOf(patient.slider("Systolic mmHg"));
    const diastolic = await boxOf(patient.slider("Diastolic mmHg"));
    expect(diastolic.y - systolic.y).toBeGreaterThanOrEqual(43);
    const hr = await boxOf(patient.channel("HR"));
    const value = await boxOf(patient.valueButton("HR"));
    expect(value.x + value.width).toBeGreaterThan(hr.x + hr.width * 0.7);
    for (const name of ["Decrease Systolic", "Increase Systolic", "Decrease Diastolic"]) {
      const button = await boxOf(patient.channel("NIBP").getByRole("button", { name }));
      expect(button.width).toBeGreaterThanOrEqual(43.5);
      expect(button.height).toBeGreaterThanOrEqual(35);
    }
    const sideScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(sideScroll).toBe(false);
    await expectNoAxeViolations(page);
  });

  for (const size of [COMPACT, LARGE]) {
    test(`MX-61 MX-66 at ${String(size.width)} x ${String(size.height)} each channel starts with its sensor switch, RR has the placeholder, the pads card is a seventh column and neither the page nor the desk scrolls`, async ({
      page,
      session,
    }) => {
      await session.instructor.command({ type: "startRun" });
      await attachEverything(session.instructor);
      const devicePage = await page.context().newPage();
      await pinDeviceClient(devicePage);
      await new MonitorL15Page(devicePage).open(session.sessionCode);
      await expect.poll(() => session.instructor.deviceInstanceId()).toBeDefined();

      await page.setViewportSize(size);
      await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
      const patient = new PatientTabPage(page);
      await patient.showScreen();
      await expect(patient.sensor("ecg")).toBeChecked();

      const boxes = await deskBoxes(patient);
      for (const [name, channel] of [
        ["ecg", boxes.hr],
        ["spo2", boxes.spo2],
        ["cuff", boxes.bp],
        ["capnography", boxes.etco2],
        ["temperature", boxes.temperature],
      ] as const) {
        const switchBox = await boxOf(patient.sensor(name));
        expect(switchBox.y).toBeGreaterThanOrEqual(channel.y);
        expect(switchBox.y + switchBox.height).toBeLessThan(channel.y + 120);
        expect(switchBox.x).toBeGreaterThanOrEqual(channel.x);
        expect(switchBox.x + switchBox.width).toBeLessThanOrEqual(channel.x + channel.width);
        // MX-115 MX-116: the card is 56 px high and as wide as the channel inside its 6 px of padding and its edge.
        expect(switchBox.height, `${name}: the card is 56 px high`).toBe(56);
        expect(switchBox.width, `${name}: the card fills the channel`).toBeGreaterThanOrEqual(
          channel.width - 14.5,
        );
        expect(
          switchBox.y - channel.y,
          `${name}: 8 px of padding above the card`,
        ).toBeLessThanOrEqual(10);
        const label = patient.sensor(name).locator("span").last();
        await expect(label).toHaveCSS("white-space", "nowrap");
        await expect(label).toHaveCSS("text-overflow", "ellipsis");
        await expect(label).toHaveCSS("font-size", "11px");
        expect(
          await label.evaluate((element) => element.getBoundingClientRect().height),
          `${name}: the label is one line`,
        ).toBeLessThan(16);
      }
      await expect(patient.channel("RR").getByRole("switch")).toHaveCount(0);
      await expect(
        patient.channel("RR").getByText(/^(no sensor|bez čidla|без датчика)$/u),
      ).toBeVisible();

      const pads = await boxOf(patient.padsCard());
      expect(pads.x).toBeGreaterThanOrEqual(boxes.temperature.x + boxes.temperature.width);
      expect(Math.abs(pads.y - boxes.hr.y)).toBeLessThanOrEqual(1);
      expect(pads.height).toBeLessThan(boxes.hr.height / 2);
      expect(pads.width).toBeLessThanOrEqual(boxes.temperature.width + 1);
      expect(pads.width).toBeGreaterThan(boxes.temperature.width * 0.8);
      expect(await documentScrolls(page)).toBe(false);
      expect(await patient.deskScrolls()).toBe(false);
    });
  }

  test("MX-115 a tap on the padding of the ECG card, outside its track and its label, turns the sensor off on the real server and the monitor asks for the leads", async ({
    page,
    session,
    serverControl,
  }) => {
    test.setTimeout(120_000);
    await session.instructor.command({ type: "startRun" });
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode);
    await device.boot();
    await startMonitoring(session.instructor);
    await device.advance(VALUES_SETTLE_MS);
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.sensor("ecg")).toBeChecked();
    await expect(device.messageArea()).not.toContainText("Connect ECG Leads");
    const card = await boxOf(patient.sensor("ecg"));
    expect(card.height).toBe(56);
    expect(card.width).toBeGreaterThanOrEqual(44);
    // The corner of the card is padding: the track and the label are further in (MX-115).
    await patient.sensor("ecg").click({ position: { x: 3, y: 3 } });
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect
      .poll(() => session.instructor.snapshot()?.attachments.ecgLeads)
      .toEqual({ set: "none", off: [] });
    await expect(patient.sensor("ecg")).not.toBeChecked();
    await device.advance(2_000);
    await expect(device.messageArea()).toContainText("Connect ECG Leads");
    await devicePage.close();
  });

  test("MX-115 MX-116 at 390 x 844 the sensor card starts each channel row, 56 px high, with a 44 px target, and RR has the dashed placeholder of its size", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await attachEverything(session.instructor);
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    const row = await boxOf(patient.channel("HR"));
    for (const name of ["ecg", "spo2", "cuff", "capnography", "temperature"] as const) {
      const card = await boxOf(patient.sensor(name));
      expect(card.height, name).toBe(56);
      expect(card.width, name).toBeGreaterThanOrEqual(44);
      expect(card.x, `${name}: at the start of the row`).toBeLessThan(row.x + 24);
    }
    const placeholder = await boxOf(
      patient
        .channel("RR")
        .getByText(/^(no sensor|bez čidla|без датчика)$/u)
        .locator("xpath=.."),
    );
    expect(placeholder.height).toBe(56);
    expect(placeholder.width).toBeLessThanOrEqual((await boxOf(patient.sensor("ecg"))).width + 1);
    expect(await documentScrolls(page)).toBe(false);
  });

  test("MX-61 MX-62 a sensor that is off greys the value and says 'monitor shows nothing', RR follows the capnography line, and the controls keep working", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await attachEverything(session.instructor);
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    await new MonitorL15Page(devicePage).open(session.sessionCode);
    await expect.poll(() => session.instructor.deviceInstanceId()).toBeDefined();

    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.channel("Temp")).not.toContainText("monitor shows nothing");

    await patient.sensor("temperature").click();
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect.poll(() => session.instructor.snapshot()?.attachments.tempProbe).toBe(false);
    await expect(patient.channel("Temp")).toContainText("monitor shows nothing");
    await expect(patient.valueButton("Temp")).toHaveText("36.8");
    await expect(patient.valueButton("Temp")).toBeEnabled();
    await expect(patient.stepButton("Temp", "increase")).toBeEnabled();

    await expect(patient.channel("RR")).not.toContainText("monitor shows nothing");
    await patient.sensor("capnography").click();
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect(patient.channel("RR")).toContainText("monitor shows nothing");
    await expect(patient.channel("EtCO2")).toContainText("monitor shows nothing");
    await expect(patient.valueButton("RR")).toBeEnabled();
  });

  test("MX-61 MX-63 on the real server the ECG switch takes the cable off, turning it on opens the dialog with the last cable, and the monitor asks for the leads and stops asking", async ({
    page,
    session,
    serverControl,
  }) => {
    test.setTimeout(120_000);
    await session.instructor.command({ type: "startRun" });
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode);
    await device.boot();
    await startMonitoring(session.instructor);
    await device.advance(VALUES_SETTLE_MS);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.sensor("ecg")).toBeChecked();
    await expect(device.messageArea()).not.toContainText("Connect ECG Leads");

    await patient.sensor("ecg").click();
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect
      .poll(() => session.instructor.snapshot()?.attachments.ecgLeads)
      .toEqual({ set: "none", off: [] });
    await expect(patient.sensor("ecg")).not.toBeChecked();
    await device.advance(2_000);
    await expect(device.messageArea()).toContainText("Connect ECG Leads");

    // Turning it on opens the dialog with the cable of before; "Cancel" sends nothing and leaves the switch off.
    const sent = session.instructor.eventsOfType("setAttachment").length;
    await patient.sensor("ecg").click();
    await expect(patient.ecgCable(/^(5 leads|5 svodů)/u)).toHaveAttribute("aria-checked", "true");
    await patient.ecgCancel().click();
    await expect(patient.ecgDialog()).toBeHidden();
    await expect(patient.sensor("ecg")).not.toBeChecked();
    expect(session.instructor.eventsOfType("setAttachment")).toHaveLength(sent);

    await patient.sensor("ecg").click();
    await patient.ecgApply().click();
    await expect(patient.ecgDialog()).toBeHidden();
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect
      .poll(() => session.instructor.snapshot()?.attachments.ecgLeads)
      .toEqual({ set: "limb5", off: [] });
    await expect(patient.sensor("ecg")).toBeChecked();
    await device.advance(2_000);
    await expect(device.messageArea()).not.toContainText("Leads Off");
    await devicePage.close();
  });

  for (const language of ["en", "cs", "uk"] as const) {
    test(`MX-67 at 1180 x 820 the sliders icon of HR and NIBP does not touch the name of its channel (${language})`, async ({
      page,
      session,
    }) => {
      await session.instructor.command({ type: "startRun" });
      await page.setViewportSize(COMPACT);
      const panel = new ControlPanelPage(page);
      if (language === "cs") {
        await panel.useCzech();
      } else if (language === "uk") {
        await panel.useUkrainian();
      }
      await panel.open(session.sessionId, session.instructorToken);
      const patient = new PatientTabPage(page);
      await patient.showScreen();
      for (const target of ["ecg", "nibp"] as const) {
        const icon = patient.advancedIcon(target);
        await expect(icon).toBeVisible();
        // The name is translated after the language of the page has loaded: measure it once it has its text.
        await expect(
          icon
            .locator("xpath=ancestor::*[contains(@class, 'nameRow')]")
            .locator("[class*='_name_']"),
        ).not.toBeEmpty();
        const overlap = await icon.evaluate((button): string => {
          const name = button.closest("[class*='nameRow']")?.querySelector("[class*='_name_']");
          const text = name?.firstChild;
          if (text === null || text === undefined) {
            return "no name";
          }
          const range = document.createRange();
          range.selectNodeContents(text);
          const word = range.getBoundingClientRect();
          const iconBox = button.getBoundingClientRect();
          const apart = word.right <= iconBox.left + 0.5 || word.left >= iconBox.right - 0.5;
          return apart
            ? ""
            : `${name?.textContent ?? ""} ${String(word.left)}..${String(word.right)} touches the icon ${String(iconBox.left)}..${String(iconBox.right)}`;
        });
        expect(overlap, target).toBe("");
      }
    });
  }

  for (const size of [PHONE, COMPACT, LARGE]) {
    test(`MX-67 at ${String(size.width)} x ${String(size.height)} the sliders icon is 32 x 28 px with a target of at least 44 x 44 px, the whole name row at a channel`, async ({
      page,
      session,
    }) => {
      await session.instructor.command({ type: "startRun" });
      await attachEverything(session.instructor);
      const devicePage = await page.context().newPage();
      await pinDeviceClient(devicePage);
      await new MonitorL15Page(devicePage).open(session.sessionCode);
      await expect.poll(() => session.instructor.deviceInstanceId()).toBeDefined();

      await page.setViewportSize(size);
      await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
      const patient = new PatientTabPage(page);
      await patient.showScreen();
      await expect(patient.sensor("ecg")).toBeChecked();
      for (const target of ["ecg", "nibp", "pads"] as const) {
        const icon = patient.advancedIcon(target);
        await icon.scrollIntoViewIfNeeded();
        const box = await boxOf(icon);
        expect(box.width).toBeCloseTo(32, 0);
        expect(box.height).toBeCloseTo(28, 0);
        // The hit area around the icon is measured along both axes: at least 44 px wide and 44 px high.
        const extent = await icon.evaluate((button) => {
          const rect = button.getBoundingClientRect();
          const cx = rect.x + rect.width / 2;
          const cy = rect.y + rect.height / 2;
          const reaches = (x: number, y: number): boolean => {
            const element = document.elementFromPoint(x, y);
            return element !== null && button.contains(element);
          };
          let width = 0;
          for (let x = cx - 80; x <= cx + 80; x += 1) {
            width += reaches(x, cy) ? 1 : 0;
          }
          let height = 0;
          for (let y = cy - 60; y <= cy + 60; y += 1) {
            height += reaches(cx, y) ? 1 : 0;
          }
          return { width, height };
        });
        expect(extent.width, target).toBeGreaterThanOrEqual(44);
        expect(extent.height, target).toBeGreaterThanOrEqual(44);
      }
      if (size.width >= 700) {
        // The target of a channel's icon is the whole name row: its far left end reaches the button too.
        const reachesFromLeft = await patient.advancedIcon("ecg").evaluate((button) => {
          const row = button.closest("[class*='nameRow']");
          const rowBox = row?.getBoundingClientRect();
          if (rowBox === undefined) {
            return false;
          }
          const element = document.elementFromPoint(rowBox.x + 3, rowBox.y + rowBox.height / 2);
          return element !== null && button.contains(element);
        });
        expect(reachesFromLeft).toBe(true);
      }
    });
  }

  test("PV-10 the Units dialog converts the temperature and the pressure channels at once and the stored vitals do not change", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.setViewportSize(COMPACT);
    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    const stored = session.instructor.snapshot()?.vitals;
    expect(stored).toBeDefined();
    const pressure = patient.valueButton("NIBP");
    const temperature = patient.valueButton("Temp");
    await expect(pressure).toHaveText("120/80");
    await expect(temperature).toHaveText("36.8");

    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("menuitem", { name: "Units" }).click();
    const dialog = page.getByRole("dialog", { name: "Units" });
    await dialog.getByRole("radio", { name: "°F" }).click();
    await dialog.getByRole("radio", { name: "kPa" }).last().click();
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(temperature).toHaveText("98.2");
    await expect(pressure).toHaveText("16.0/10.7");

    // A typed value is taken in the shown unit and stored in the stored one.
    await temperature.click();
    await page.getByRole("dialog").getByRole("textbox").fill("100.4");
    await page.getByRole("dialog").getByRole("button", { name: "Apply" }).click();
    await expect
      .poll(async () => {
        await serverControl.advanceClock(PATIENT_TICK_MS);
        return session.instructor.snapshot()?.vitals.temperatureC;
      })
      .toBe(38);
    expect(session.instructor.snapshot()?.vitals.systolic).toBe(stored?.systolic);
  });

  for (const theme of THEMES) {
    test(`PV-10 the opened Units dialog has no accessibility violations in the ${theme} theme`, async ({
      page,
      session,
    }) => {
      await session.instructor.command({ type: "startRun" });
      await new ThemePage(page).useStored(theme);
      await page.setViewportSize(COMPACT);
      await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
      await new PatientTabPage(page).showScreen();
      await page.getByRole("button", { name: "More" }).click();
      await page.getByRole("menuitem", { name: "Units" }).click();
      const dialog = page.getByRole("dialog", { name: "Units" });
      await expect(dialog).toBeVisible();
      await expectNoAxeViolations(page);
      await dialog.getByRole("radio", { name: "°F" }).click();
      await expectNoAxeViolations(page);
    });
  }

  for (const theme of THEMES) {
    test(`MX-30 the run screen has no accessibility violations in the ${theme} theme, in both densities, and its tiles stay 44 px`, async ({
      page,
      session,
    }) => {
      await session.instructor.command({ type: "startRun" });
      await new ThemePage(page).useStored(theme);
      await page.setViewportSize(COMPACT);
      await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
      const patient = new PatientTabPage(page);
      await patient.showScreen();
      await expect(patient.perfusionYes()).toBeVisible();
      for (const size of [COMPACT, LARGE]) {
        await page.setViewportSize(size);
        await expect(patient.rhythmCard()).toBeVisible();
        await openBoth(patient);
        await expectNoAxeViolations(page);
        const buttons = page.getByRole("group", { name: /^(Change rhythm|Změnit rytmus)$/u });
        const all = await buttons.getByRole("button").all();
        for (const button of all) {
          expect((await button.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(43.5);
        }
      }
    });
  }
});
