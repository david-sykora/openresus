import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { RunPage } from "../pages/run.page.js";
import { ScenarioViewPage } from "../pages/scenario-view.page.js";
import { ThemePage } from "../pages/theme.page.js";
import { expectNoAxeViolations } from "../support/axe.js";

import type { TestSession } from "../fixtures/test.js";
import type { ThemeName } from "../pages/theme.page.js";
import type { Locator, Page } from "@playwright/test";

const COMPACT = { width: 1180, height: 820 } as const;
const LARGE = { width: 1920, height: 1080 } as const;
const PHONE = { width: 390, height: 844 } as const;
const THEMES: readonly ThemeName[] = ["light", "dark"];

/** Time the charge to 200 J takes (L15-MAN-012), the discharge dimming (L15-MAN-021) and a margin. */
const CHARGE_200_MS = 5_700;
const DISCHARGE_MS = 300;
const SETTLE_MS = 100;

/** Chooses the scenario `als-adult` and starts the run. */
async function startRunWithScenario(session: TestSession): Promise<void> {
  await session.instructor.command(
    InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
  );
  await session.instructor.command({ type: "startRun" });
}

/** The position and size of an element on the screen. */
interface Bounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The size of an element on the screen. */
interface Size {
  readonly width: number;
  readonly height: number;
}

/** The size of a rendered element in whole pixels; fails when it has none. */
async function sizeOf(locator: Locator): Promise<Size> {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error("The element is not rendered");
  }
  return { width: Math.round(box.width), height: Math.round(box.height) };
}

/**
 * Opens the panel "Tasks" of a control panel page whose clock is paused, or running when axe has to
 * use timers.
 */
async function openView(
  page: Page,
  session: TestSession,
  size: Size = COMPACT,
  clock: "paused" | "running" = "paused",
): Promise<ScenarioViewPage> {
  await page.setViewportSize(size);
  const panel = new ControlPanelPage(page);
  if (clock === "paused") {
    await panel.openFrozen(session.sessionId, session.instructorToken);
  } else {
    await panel.open(session.sessionId, session.instructorToken);
  }
  const view = new ScenarioViewPage(page);
  await view.openPanel();
  return view;
}

const CPR = "Start chest compressions and ventilation 30:2";

/** The position and size of a rendered element in whole pixels; fails when it has none. */
async function boundsOf(locator: Locator): Promise<Bounds> {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error("The element is not rendered");
  }
  return {
    x: Math.round(box.x),
    y: Math.round(box.y),
    width: Math.round(box.width),
    height: Math.round(box.height),
  };
}

/** Shows the chronology of the debriefing and expects a row with this text (the run screen has no run log, MX-24, MX-25). */
async function expectChronologyRow(page: Page, text: RegExp): Promise<void> {
  const debriefing = new DebriefingPage(page);
  await debriefing.openFrame();
  await debriefing.showChronology();
  await expect(debriefing.entry(text)).toBeVisible();
}

test.describe("scenario content in the panel Tasks", () => {
  test("SV-01 SV-03 MX-21 the panel at 1180 x 820 keeps its key controls on screen and its sizes, and a task is marked with the offset", async ({
    page,
    session,
    serverControl,
  }) => {
    await startRunWithScenario(session);
    await serverControl.advanceClock(60_000);
    const view = await openView(page, session);

    // Header and the first tasks are on screen at once, nothing is squeezed to 0 px; the phases are the strip's.
    await expect(
      view.region().getByRole("heading", { level: 2, name: "Scenario · ALS adult" }),
    ).toBeVisible();
    await expect(view.region().getByText("male, 62 years, 80 kg")).toBeVisible();
    await expect(view.endButton()).toBeInViewport({ ratio: 1 });
    await expect(view.mode("Automatic")).toBeInViewport({ ratio: 1 });
    await expect(view.row(`${CPR}, not done`)).toBeInViewport({ ratio: 1 });
    await expect(view.time(/^now /u)).toBeInViewport({ ratio: 1 });
    await expect(view.phases().getByRole("button")).toHaveCount(9);
    const letter = view.card("VF – cycle 1").locator("span[aria-hidden='true']").first();
    expect(await sizeOf(letter)).toEqual({ width: 36, height: 36 });
    expect(await sizeOf(view.box(`${CPR}, not done`))).toEqual({ width: 30, height: 30 });
    const description = await sizeOf(view.card("VF – cycle 1").locator("p[title]"));
    expect(description.height).toBeGreaterThanOrEqual(18);

    // A task is marked 30 s ago: "Recording time" returns to now after it.
    await view.time("−30 s").click();
    await view.row(`${CPR}, not done`).click();
    await expect.poll(() => session.instructor.eventsOfType("markCriterion")).toHaveLength(1);
    const [mark] = session.instructor.eventsOfType("markCriterion");
    expect(mark?.payload).toMatchObject({ criterionId: "start-cpr", mark: "met" });
    expect(mark?.payload.atMs).toBeLessThan(mark?.sessionTimeMs ?? 0);
    await expect(view.row(new RegExp(`^${CPR}, met at`, "u"))).toBeVisible();
    await expect(view.time(/^now /u)).toBeChecked();
    // The next tap cycles to not met and the one after clears it.
    await view.row(new RegExp(`^${CPR}, met at`, "u")).click();
    await expect(view.row(`${CPR}, not met`)).toBeVisible();
    await view.row(`${CPR}, not met`).click();
    await expect(view.row(`${CPR}, not done`)).toBeVisible();
  });

  test("SV-01 SV-02 MX-14 a phase jump from the strip asks first, the past phase is dimmed in the panel with its open tasks, and the extra tasks stay last", async ({
    page,
    session,
  }) => {
    await startRunWithScenario(session);
    const view = await openView(page, session);
    await view.row(`${CPR}, not done`).click();
    await expect(view.row(`${CPR}, not done`)).toHaveCount(0);
    await new RunPage(page).closeTasks();

    // Escape cancels the jump and the focus returns to the phase button.
    const third = view.phase(/^3\. VF after the 2nd shock/u);
    await third.focus();
    await third.click();
    await expect(view.jumpDialog()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(view.jumpDialog()).toBeHidden();
    await expect(third).toBeFocused();
    expect(session.instructor.eventsOfType("scenarioPhaseEntered")).toHaveLength(1);

    // Confirming goes there: the new phase is current, the first two are past cards.
    await third.click();
    await view.jumpDialog().getByRole("button", { name: "Go" }).click();
    await expect
      .poll(() => session.instructor.eventsOfType("scenarioPhaseEntered"))
      .toHaveLength(2);
    await expect(view.phase(/^3\. VF after the 2nd shock/u)).toHaveAttribute(
      "aria-current",
      "step",
    );
    await view.openPanel();
    await expect(view.card("VF after the 2nd shock")).toContainText("Current phase");
    const past = view.card("VF – cycle 1");
    await expect(past).toBeVisible();
    await expect(past.getByRole("button", { name: /^Apply the pads/u })).toBeVisible();
    await expect(past.getByRole("button", { name: new RegExp(`^${CPR}`, "u") })).toHaveCount(0);
    await past.getByRole("button", { name: "Show all VF – cycle 1" }).click();
    await expect(past.getByRole("button", { name: new RegExp(`^${CPR}`, "u") })).toBeVisible();
    await expect(view.card("Communication")).toBeVisible();
    // The order on the page: current card, past cards, extra groups.
    const titles = await view.region().getByRole("heading", { level: 3 }).allTextContents();
    expect(titles.slice(0, 4)).toEqual([
      "VF after the 2nd shock",
      "VF – cycle 1",
      "VF – cycle 2",
      "Communication",
    ]);
  });

  test("SV-02 the mode toggle and 'End scenario' send their commands, and the ended panel is frozen", async ({
    page,
    session,
  }) => {
    await startRunWithScenario(session);
    const view = await openView(page, session);
    await view.mode("Ask").click();
    await expect.poll(() => session.instructor.eventsOfType("scenarioModeChanged")).toHaveLength(1);
    await expect(view.mode("Ask")).toBeChecked();

    await view.endButton().click();
    await expect(view.endDialog()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(view.endDialog()).toBeHidden();
    await expect(view.endButton()).toBeFocused();
    expect(session.instructor.eventsOfType("scenarioEnded")).toHaveLength(0);
    await view.endButton().click();
    await view.endDialog().getByRole("button", { name: "End", exact: true }).click();
    await expect.poll(() => session.instructor.eventsOfType("scenarioEnded")).toHaveLength(1);

    await expect(view.region().getByText("ended", { exact: true })).toBeVisible();
    await expect(view.endButton()).toHaveCount(0);
    await expect(view.phase(/^2\. VF – cycle 2/u)).toBeDisabled();
    await expect(view.region().getByText("TRANSITION TO THE NEXT PHASE")).toHaveCount(0);
    // The tasks stay tickable after the end.
    await view.row(`${CPR}, not done`).click();
    await expect(view.row(new RegExp(`^${CPR}, met`, "u"))).toBeVisible();
  });

  test("SV-01 SV-03 a shock on the monitor ticks the task by itself, a tap confirms it and the pending bar stays on screen", async ({
    page,
    context,
    session,
  }) => {
    test.setTimeout(180_000);
    await session.instructor.command({ type: "setAttachment", attachment: "pads", value: true });
    const devicePage = await context.newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode);
    await device.boot();
    await startRunWithScenario(session);
    await expect(device.energyBolt()).toBeVisible();
    await device.press("ENERGY SELECT down");
    await expect(device.menuPanel()).toContainText("200 J");
    await device.press("CHARGE");
    await device.advance(CHARGE_200_MS + SETTLE_MS);
    await expect(device.menuPanel()).toContainText("200J Available");
    await device.press("SHOCK");
    await device.advance(DISCHARGE_MS + SETTLE_MS);
    await expect.poll(() => session.instructor.eventsOfType("defibrillate")).toHaveLength(1);

    const view = await openView(page, session);
    const shock = view.row(/^First shock \(at least 150 J\), met automatically at /u);
    await expect(shock).toBeVisible();
    await expect(shock).toContainText(/AUTO.*MonitorL15 [0-9a-f]{4}/u);
    await expect(shock).toContainText("tap to confirm");
    // The pending transition is in the bar under the phase strip, not in the view.
    const run = new RunPage(page);
    await expect(view.region().locator("[data-kind='pending']")).toHaveCount(0);
    await expect(run.transitionBar()).toHaveAttribute("data-kind", "pending");
    await expect(run.transitionBar().getByRole("button", { name: "Now" })).toBeInViewport({
      ratio: 1,
    });
    // The tap confirms the tick with the time of the shock; it stays met and is no longer AUTO pending.
    await shock.click();
    await expect.poll(() => session.instructor.eventsOfType("markCriterion")).toHaveLength(1);
    const [confirmed] = session.instructor.eventsOfType("markCriterion");
    expect(confirmed?.payload).toMatchObject({ criterionId: "first-shock", mark: "met" });
    await expect(
      view.row(/^First shock \(at least 150 J\), met automatically, confirmed at /u),
    ).toBeVisible();
    await devicePage.close();
  });

  test("SV-03 MX-22 a category note is saved, and an unsaved one is asked about before the panel is closed", async ({
    page,
    session,
  }) => {
    await startRunWithScenario(session);
    const view = await openView(page, session);
    await view.noteButton("Note… VF – cycle 1").click();
    await page.getByLabel("Note: VF – cycle 1").fill("Adrenaline late");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(view.region().getByText("Adrenaline late")).toBeVisible();
    await expect.poll(() => session.instructor.eventsOfType("setCategoryNote")).toHaveLength(1);

    await view.noteButton("Note… Communication").click();
    await page.getByLabel("Note: Communication").fill("Unsaved");
    await new RunPage(page).tasksPanel().getByRole("button", { name: "Close" }).click();
    const question = page.getByRole("dialog", { name: "Discard changes?" });
    await expect(question).toBeVisible();
    await question.getByRole("button", { name: "Keep editing" }).click();
    await expect(page.getByLabel("Note: Communication")).toHaveValue("Unsaved");
    await new RunPage(page).tasksPanel().getByRole("button", { name: "Close" }).click();
    await page
      .getByRole("dialog", { name: "Discard changes?" })
      .getByRole("button", { name: "Discard" })
      .click();
    await expect(page.getByRole("region", { name: "Patient", exact: true })).toBeVisible();
  });

  test("SV-01 DB-04 MX-21 the phone has one column, no horizontal page scroll, and the phase strip scrolls inside its own box", async ({
    page,
    session,
  }) => {
    await startRunWithScenario(session);
    const view = await openView(page, session, PHONE, "running");
    const scroll = await page.evaluate(() => ({
      page: document.documentElement.scrollWidth,
      content: document.querySelector<HTMLElement>('[data-region="content"]')?.scrollWidth ?? 0,
      client: document.querySelector<HTMLElement>('[data-region="content"]')?.clientWidth ?? 0,
    }));
    expect(scroll.page).toBeLessThanOrEqual(PHONE.width);
    expect(scroll.content).toBeLessThanOrEqual(scroll.client);
    const row = await view.phases().evaluate((element) => ({
      scrolls: element.scrollWidth > element.clientWidth,
      pageWidth: document.documentElement.scrollWidth,
    }));
    expect(row.scrolls).toBe(true);
    expect(row.pageWidth).toBeLessThanOrEqual(PHONE.width);
    await expect(view.endButton()).toBeInViewport({ ratio: 1 });
    await expect(view.row(`${CPR}, not done`)).toBeVisible();
    await expectNoAxeViolations(page);
  });

  for (const theme of THEMES) {
    test(`DB-04 the panel has no accessibility violations: normal, with past cards, proposal and ended (${theme} theme)`, async ({
      page,
      session,
      serverControl,
    }) => {
      test.setTimeout(180_000);
      await new ThemePage(page).useStored(theme);
      await startRunWithScenario(session);
      const view = await openView(page, session, COMPACT, "running");
      await expectNoAxeViolations(page);

      // Three past cards (dimmed), one of them with all its rows.
      await session.instructor.command(
        InstructorCommandSchema.parse({ type: "goToPhase", phaseId: "vf-after-third-shock" }),
      );
      await expect(view.card("VF – cycle 1")).toBeVisible();
      await view.row(`${CPR}, not done`).click();
      await view
        .card("VF – cycle 1")
        .getByRole("button", { name: /^Show all/u })
        .click();
      await expectNoAxeViolations(page);

      // The jump question of the strip, with the focus inside the dialog.
      await new RunPage(page).closeTasks();
      await view.phase(/^1\. VF – cycle 1/u).click();
      await expect(view.jumpDialog()).toBeVisible();
      await expectNoAxeViolations(page);
      await page.keyboard.press("Escape");
      await view.openPanel();

      // A proposal of the ask mode.
      await session.instructor.command({ type: "setTransitionMode", mode: "ask" });
      await session.instructor.command(
        InstructorCommandSchema.parse({ type: "goToPhase", phaseId: "vf-second-cycle" }),
      );
      await serverControl.advanceClock(301_000);
      await expect(page.locator("[data-kind='proposal']").first()).toBeVisible();
      await expect(
        page.locator("[data-kind='proposal']").first().getByRole("button", { name: "Confirm" }),
      ).toBeInViewport({ ratio: 1 });
      await expectNoAxeViolations(page);

      // The end question and the ended panel.
      await view.endButton().click();
      await expect(view.endDialog()).toBeVisible();
      await expectNoAxeViolations(page);
      await view.endDialog().getByRole("button", { name: "End", exact: true }).click();
      await expect(view.region().getByText("ended", { exact: true })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }

  test("SV-01 MX-21 the panel at 1920 x 1080 is one column: the past phases and the extra groups stand under each other", async ({
    page,
    session,
  }) => {
    await startRunWithScenario(session);
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "goToPhase", phaseId: "rosc" }),
    );
    const view = await openView(page, session, LARGE);
    const first = await view.card("VF – cycle 1").boundingBox();
    const last = await view.card("Scene orientation").boundingBox();
    if (first === null || last === null) {
      throw new Error("The cards are not rendered");
    }
    // One column at every width (MX-21): the cards stand under each other.
    expect(Math.abs(last.x - first.x)).toBeLessThan(2);
    expect(last.y).toBeGreaterThan(first.y);
  });
});

test.describe("phase strip", () => {
  test("MX-10 MX-11 MX-12 MX-13 the strip at 1180 x 820 and 1920 x 1080 has 158 px cards, scrolls inside itself, keeps the page still and names the automatic transition", async ({
    page,
    session,
  }) => {
    await startRunWithScenario(session);
    const panel = new ControlPanelPage(page);
    const run = new RunPage(page);
    for (const size of [COMPACT, LARGE]) {
      await page.setViewportSize(size);
      await panel.openFrozen(session.sessionId, session.instructorToken);
      await expect(run.phaseStrip()).toBeVisible();
      const cards = await run.phaseStrip().getByRole("button").all();
      expect(cards).toHaveLength(9);
      for (const card of cards.slice(0, 3)) {
        const { width, height } = await sizeOf(card);
        expect(width).toBe(158);
        expect(height).toBeGreaterThanOrEqual(44);
      }
      const page2 = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        scrollHeight: document.documentElement.scrollHeight,
        innerHeight: window.innerHeight,
      }));
      expect(page2.scrollWidth).toBeLessThanOrEqual(size.width);
      expect(page2.scrollHeight).toBeLessThanOrEqual(page2.innerHeight);
    }
    // At 1180 x 820 beside the rail the nine cards do not fit: the row scrolls, not the page.
    await page.setViewportSize(COMPACT);
    await panel.openFrozen(session.sessionId, session.instructorToken);
    expect(await run.phaseStrip().evaluate((row) => row.scrollWidth > row.clientWidth)).toBe(true);
    const current = run.phaseCard(/^1\. VF – cycle 1/u);
    await expect(current).toHaveAttribute("aria-current", "step");
    await expect(current).toContainText("1 · VF – cycle 1");
    await expect(run.phaseCard(/^2\. VF – cycle 2/u)).toContainText("AUTOFirst shock");
    const deterioration = run.phaseCard(/^9\. Asystole/u);
    await expect(deterioration).toHaveAttribute("data-deterioration", "true");
    await expect(deterioration).toContainText("deterioration");
  });

  test("MX-11 MX-14 a tap on a phase asks first, Go sends the listed transition or goToPhase, Escape cancels and the focus returns to the card", async ({
    page,
    session,
  }) => {
    await startRunWithScenario(session);
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).openFrozen(session.sessionId, session.instructorToken);
    const run = new RunPage(page);

    // A phase that no listed transition leads to: goToPhase; the dialog says what it sets.
    const third = run.phaseCard(/^3\. VF after the 2nd shock/u);
    await third.focus();
    await third.click();
    await expect(run.jumpDialog()).toBeVisible();
    await expect(run.jumpDialog()).toContainText("Ventricular fibrillation");
    await expect(run.jumpDialog()).not.toContainText("Unsent changes");
    await page.keyboard.press("Escape");
    await expect(run.jumpDialog()).toBeHidden();
    await expect(third).toBeFocused();
    expect(session.instructor.eventsOfType("scenarioPhaseEntered")).toHaveLength(1);
    await third.click();
    await run.jumpDialog().getByRole("button", { name: "Go" }).click();
    await expect
      .poll(() => session.instructor.eventsOfType("scenarioPhaseEntered"))
      .toHaveLength(2);
    const [, jumped] = session.instructor.eventsOfType("scenarioPhaseEntered");
    expect(jumped?.payload).toMatchObject({ toPhaseId: "vf-after-second-shock", cause: "jump" });
    await expect(third).toHaveAttribute("aria-current", "step");

    // The current phase does nothing; a phase with a listed transition uses it.
    await third.click();
    await expect(run.jumpDialog()).toBeHidden();
    await run.phaseCard(/^6\. ROSC/u).click();
    await run.jumpDialog().getByRole("button", { name: "Go" }).click();
    await expect
      .poll(() => session.instructor.eventsOfType("scenarioPhaseEntered"))
      .toHaveLength(3);
    const entered = session.instructor.eventsOfType("scenarioPhaseEntered");
    expect(entered.at(-1)?.payload).toMatchObject({ toPhaseId: "rosc", cause: "forced" });
    // The new current card is scrolled into view inside the row.
    await expect(run.phaseCard(/^6\. ROSC/u)).toHaveAttribute("aria-current", "step");
    await expect(run.phaseCard(/^6\. ROSC/u)).toBeInViewport({ ratio: 1 });
  });

  test("MX-13 after the end of the scenario every card is disabled", async ({ page, session }) => {
    await startRunWithScenario(session);
    await session.instructor.command({ type: "endScenario" });
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).openFrozen(session.sessionId, session.instructorToken);
    const run = new RunPage(page);
    for (const card of await run.phaseStrip().getByRole("button").all()) {
      await expect(card).toBeDisabled();
    }
    await expect(run.phaseCard(/^1\. /u)).toBeDisabled();
  });
});

test.describe("Tasks panel", () => {
  test("MX-20 MX-21 the button opens a 620 px panel from the right at 1180 x 820 with the content of the scenario, without a phase row, and Escape closes it", async ({
    page,
    session,
  }) => {
    await startRunWithScenario(session);
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).openFrozen(session.sessionId, session.instructorToken);
    const run = new RunPage(page);
    const button = run.tasksButton();
    await expect(button).toHaveAccessibleName("Tasks 0/4");
    await expect(button).toHaveAttribute("aria-haspopup", "dialog");
    // The first item of the strip, one line, before the first card.
    const tasks = await boundsOf(button);
    const first = await boundsOf(run.phaseCard(/^1\. /u));
    const strip = await boundsOf(page.locator("[data-region='phases']"));
    expect(tasks.height).toBe(56);
    expect(tasks.x + tasks.width).toBeLessThan(first.x);
    // Centred in the strip at its own height, not stretched to the height of the cards.
    expect(Math.abs(tasks.y + tasks.height / 2 - (strip.y + strip.height / 2))).toBeLessThanOrEqual(
      1,
    );

    await button.focus();
    await button.click();
    const panel = run.tasksPanel();
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAccessibleName("Scenario · ALS adult");
    const box = await boundsOf(panel);
    expect(box.width).toBe(620);
    expect(box.height).toBe(COMPACT.height);
    expect(box.x + box.width).toBe(COMPACT.width);
    // The content: the patient, the counts, the toggle, the time of the mark, the cards; no phase
    // row.
    await expect(panel.getByText("male, 62 years, 80 kg")).toBeVisible();
    await expect(panel.getByText(/^met 0\/\d+ · late 0$/u)).toBeVisible();
    await expect(panel.getByRole("radio", { name: "Automatic" })).toBeChecked();
    await expect(panel.getByRole("radiogroup", { name: "Time of the mark" })).toBeVisible();
    await expect(panel.getByRole("button", { name: "End scenario" }).first()).toBeVisible();
    await expect(panel.getByText("TRANSITION TO THE NEXT PHASE")).toBeVisible();
    await expect(panel.getByRole("group", { name: "Scenario phases" })).toHaveCount(0);
    expect(
      await page.evaluate((): number => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(COMPACT.width);

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(button).toBeFocused();
  });

  test("MX-20 MX-21 at 390 px the button has two lines and the panel covers the window", async ({
    page,
    session,
  }) => {
    await startRunWithScenario(session);
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).openFrozen(session.sessionId, session.instructorToken);
    const run = new RunPage(page);
    const button = run.tasksButton();
    await expect(button).toBeVisible();
    const word = await boundsOf(button.locator("span").first());
    const counts = await boundsOf(button.locator("span").last());
    expect(counts.y).toBeGreaterThanOrEqual(word.y + word.height - 1);
    await expect(button.locator("span")).toHaveCount(2);
    await button.click();
    const box = await boundsOf(run.tasksPanel());
    expect(box.x).toBe(0);
    expect(box.width).toBe(PHONE.width);
    expect(box.height).toBe(PHONE.height);
    expect(
      await page.evaluate((): number => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(PHONE.width);
    await run.closeTasks();
    await expect(button).toBeFocused();
  });

  test("MX-22 closing the panel with an unsaved category note asks first, 'Keep editing' keeps the panel and the text", async ({
    page,
    session,
  }) => {
    await startRunWithScenario(session);
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).openFrozen(session.sessionId, session.instructorToken);
    const run = new RunPage(page);
    await run.openTasks();
    await run.panelButton("Note… VF – cycle 1").click();
    const field = run.tasksPanel().getByLabel("Note: VF – cycle 1");
    await field.fill("Unsaved");
    const question = page.getByRole("dialog", { name: "Discard changes?" });
    await run.tasksPanel().getByRole("button", { name: "Close" }).click();
    await expect(question).toBeVisible();
    await question.getByRole("button", { name: "Keep editing" }).click();
    await expect(question).toBeHidden();
    await expect(field).toHaveValue("Unsaved");
    await page.keyboard.press("Escape");
    await expect(question).toBeVisible();
    await question.getByRole("button", { name: "Discard" }).click();
    await expect(run.tasksPanel()).toBeHidden();
    await run.openTasks();
    await expect(run.tasksPanel().getByLabel("Note: VF – cycle 1")).toHaveCount(0);
  });

  test("MX-23 MX-90 a task ticked in the panel Tasks shows in the panel when it opens again and in the button; the screen has no region Scenario", async ({
    page,
    session,
  }) => {
    await startRunWithScenario(session);
    const view = await openView(page, session);
    const run = new RunPage(page);
    await expect(page.getByRole("region", { name: "Scenario", exact: true })).toHaveCount(0);
    await run.panelButton(new RegExp(`^${CPR}, not done$`, "u")).click();
    await expect(run.panelButton(new RegExp(`^${CPR}, met`, "u"))).toBeVisible();
    await run.closeTasks();
    await view.openPanel();
    await expect(view.row(new RegExp(`^${CPR}, met`, "u"))).toBeVisible();
    await run.closeTasks();
    await expect(run.tasksButton()).toHaveAccessibleName("Tasks 1/4");
  });
});

test.describe("tasks panel and the bar under the strip", () => {
  test("MX-20 MX-24 a shock on the monitor makes the transition pending, the countdown runs, the pause stops it and the phase changes", async ({
    page,
    context,
    session,
    serverControl,
  }) => {
    test.setTimeout(180_000);
    await session.instructor.command({ type: "setAttachment", attachment: "pads", value: true });
    const devicePage = await context.newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode);
    await device.boot();
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
    );
    // The monitor shows the starting state of the scenario at once, before the run starts.
    await expect(device.energyBolt()).toBeVisible();
    await session.instructor.command({ type: "startRun" });

    // The 200 J shock leads to the transition, which is pending for 5 s of the simulation. The
    // panel opens after it: the clock of the context is shared by all pages and the pages move
    // it during the charge, while the clock of the server moves only when the test says so.
    await device.press("ENERGY SELECT down");
    await expect(device.menuPanel()).toContainText("200 J");
    await device.press("CHARGE");
    await device.advance(CHARGE_200_MS + SETTLE_MS);
    await expect(device.menuPanel()).toContainText("200J Available");
    await device.press("SHOCK");
    await device.advance(DISCHARGE_MS + SETTLE_MS);
    await expect.poll(() => session.instructor.eventsOfType("defibrillate")).toHaveLength(1);

    await page.setViewportSize(COMPACT);
    const panel = new ControlPanelPage(page);
    await panel.openFrozen(session.sessionId, session.instructorToken);
    const run = new RunPage(page);
    await expect(run.tasksButton()).toBeVisible();
    await expect(run.currentPhase()).toHaveAccessibleName(/^1\. /u);
    await expect(run.phaseStrip().getByRole("listitem")).toHaveCount(9);
    await expect(page.getByRole("complementary")).toHaveCount(0);
    await expect(run.overrideBar()).toHaveCount(0);
    await expect(run.transitionBar()).toHaveAttribute("data-kind", "pending");
    // At 1180 x 820 the bar stays on screen: both buttons are reachable at once.
    await expect(run.transitionBar().getByRole("button", { name: "Now" })).toBeInViewport({
      ratio: 1,
    });
    await expect(run.transitionBar().getByRole("button", { name: "Cancel" })).toBeInViewport({
      ratio: 1,
    });
    const countdown = async (): Promise<string> =>
      (await run.transitionBar().locator("[aria-hidden='true']").first().textContent()) ?? "";
    const first = await countdown();
    expect(first).toBe("0:05");

    // The countdown moves with the clock of the page and stops while the run is paused.
    await page.clock.runFor(2_000);
    const ticking = await countdown();
    expect(ticking).not.toBe(first);
    await panel.timerButton(/^Pause run$/u).click();
    await expect(panel.timerButton(/^Resume run$/u)).toBeVisible();
    const frozen = await countdown();
    await page.clock.runFor(10_000);
    expect(await countdown()).toBe(frozen);
    await panel.timerButton(/^Resume run$/u).click();
    await expect(panel.timerButton(/^Pause run$/u)).toBeVisible();

    // The hold runs out on the server: the next phase is entered and the chronology says so.
    await serverControl.advanceClock(6_000);
    await expect(run.currentPhase()).toHaveAccessibleName(/^2\. /u);
    await expect(run.transitionBar()).toHaveCount(0);
    await expectChronologyRow(page, /Scenario: phase VF – cycle 2 \(automatically\)/u);
    await devicePage.close();
  });

  test("MX-21 a tapped transition in the panel fires at once, a change by hand shows the yellow bar and the phase sets it again", async ({
    page,
    session,
  }) => {
    await startRunWithScenario(session);
    await page.setViewportSize(COMPACT);
    const panel = new ControlPanelPage(page);
    await panel.openFrozen(session.sessionId, session.instructorToken);
    const run = new RunPage(page);
    await expect(run.tasksButton()).toHaveAccessibleName("Tasks 0/4");
    await run.openTasks();

    // The description keeps its lines at 1180 x 820: the panel scrolls, nothing in it is squeezed.
    await expect(run.description()).toBeVisible();
    const description = await run.description().boundingBox();
    expect(description?.height ?? 0).toBeGreaterThanOrEqual(40);

    // A task is ticked with a tap, the panel shows it met and the button counts it.
    await run.panelButton(/^Start chest compressions and ventilation 30:2, not done$/u).click();
    await expect(
      run.panelButton(/^Start chest compressions and ventilation 30:2, met/u),
    ).toBeVisible();
    await run.closeTasks();
    await expect(run.tasksButton()).toHaveAccessibleName("Tasks 1/4");

    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "setRhythm", rhythmId: "sinus" }),
    );
    await expect(run.overrideBar()).toContainText("Changed by hand: rhythm. The scenario goes on.");
    await run.overrideBar().getByRole("button", { name: "Set from the phase" }).click();
    await expect(run.overrideBar()).toHaveCount(0);

    await run.openTasks();
    await run.panelButton(/^ROSC, Instructor, /u).click();
    await run.closeTasks();
    await expect(run.currentPhase()).toHaveAccessibleName(/^6\. ROSC/u);
    await expectChronologyRow(page, /Scenario: phase ROSC \(forced by the instructor\)/u);
  });

  for (const theme of THEMES) {
    test(`the run screen with the strip and the panel has no accessibility violations in every state in the ${theme} theme`, async ({
      page,
      session,
      serverControl,
    }) => {
      test.setTimeout(180_000);
      await new ThemePage(page).useStored(theme);
      await startRunWithScenario(session);
      await page.setViewportSize(COMPACT);
      const panel = new ControlPanelPage(page);
      await panel.open(session.sessionId, session.instructorToken);
      const run = new RunPage(page);
      await expect(run.tasksButton()).toBeVisible();
      // Normal, with the panel open, and a patient changed by hand.
      await expectNoAxeViolations(page);
      await run.openTasks();
      await expectNoAxeViolations(page);
      await run.closeTasks();
      await session.instructor.command(
        InstructorCommandSchema.parse({ type: "setRhythm", rhythmId: "sinus" }),
      );
      await expect(run.overrideBar()).toContainText("Changed by hand");
      await expectNoAxeViolations(page);
      // A pending deterioration: the red box.
      await serverControl.advanceClock(301_000);
      await expect(run.transitionBar()).toHaveAttribute("data-kind", "pending");
      // The bar stays on screen: both buttons are reachable at once.
      await expect(run.transitionBar().getByRole("button", { name: "Now" })).toBeInViewport({
        ratio: 1,
      });
      await expect(run.transitionBar().getByRole("button", { name: "Cancel" })).toBeInViewport({
        ratio: 1,
      });
      await expectNoAxeViolations(page);
      // A cancelled one stays as a rejected row; a proposal in the ask mode.
      await run.transitionBar().getByRole("button", { name: "Cancel" }).click();
      await run.openTasks();
      await expect(run.tasksPanel().getByText(/rejected/u)).toBeVisible();
      await expectNoAxeViolations(page);
      await run.closeTasks();
      await session.instructor.command({ type: "setTransitionMode", mode: "ask" });
      await session.instructor.command(
        InstructorCommandSchema.parse({ type: "goToPhase", phaseId: "vf-second-cycle" }),
      );
      await serverControl.advanceClock(301_000);
      await expect(run.transitionBar()).toHaveAttribute("data-kind", "proposal");
      await expect(run.transitionBar().getByRole("button", { name: "Confirm" })).toBeInViewport({
        ratio: 1,
      });
      await expect(run.transitionBar().getByRole("button", { name: "Reject" })).toBeInViewport({
        ratio: 1,
      });
      await expectNoAxeViolations(page);
      // The green end of the scenario, and the ended scenario.
      await session.instructor.command(
        InstructorCommandSchema.parse({ type: "goToPhase", phaseId: "handover" }),
      );
      await run.openTasks();
      await expect(run.tasksPanel().getByText(/End of the scenario\./u)).toBeVisible();
      await expectNoAxeViolations(page);
      await run.panelButton("End scenario").first().click();
      await page
        .getByRole("dialog", { name: "End the scenario?" })
        .getByRole("button", { name: "End" })
        .click();
      await expect(run.tasksButton()).toHaveAccessibleName("Tasks");
      await expect(run.tasksPanel().getByText("ended", { exact: true })).toBeVisible();
      await expectNoAxeViolations(page);
    });

    test(`the red end of a deterioration branch has no accessibility violations in the ${theme} theme`, async ({
      page,
      session,
    }) => {
      await new ThemePage(page).useStored(theme);
      await startRunWithScenario(session);
      await page.setViewportSize(COMPACT);
      await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
      const run = new RunPage(page);
      await session.instructor.command(
        InstructorCommandSchema.parse({ type: "goToPhase", phaseId: "asystole" }),
      );
      await run.openTasks();
      await expect(run.tasksPanel().getByText(/The scenario ends on this branch/u)).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }

  test("MX-10 the phone shows the phase strip and the bar under the header, and no accessibility violations", async ({
    page,
    session,
    serverControl,
  }) => {
    test.setTimeout(120_000);
    await startRunWithScenario(session);
    await page.setViewportSize({ width: 390, height: 844 });
    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    const run = new RunPage(page);
    await expect(run.phaseStrip()).toBeVisible();
    await expect(page.getByRole("region", { name: /^SCENARIO · / })).toHaveCount(0);
    expect(
      await page.evaluate((): number => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await expectNoAxeViolations(page);
    await serverControl.advanceClock(301_000);
    await expect(run.transitionBar()).toHaveAttribute("data-kind", "pending");
    await expectNoAxeViolations(page);
  });
});
