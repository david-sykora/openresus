import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { ScenarioViewPage } from "../pages/scenario-view.page.js";

import type { TestSession } from "../fixtures/test.js";
import type { Page } from "@playwright/test";

const COMPACT = { width: 1180, height: 820 } as const;

/** A property of the window that only a page that was never reloaded still has. */
const MARKER = "scenarioLanguagesMarker";

/** Chooses `als-adult`, starts the run and lets 60 s of the run pass. */
async function playScenario(
  session: TestSession,
  advanceClock: (ms: number) => Promise<void>,
): Promise<void> {
  await session.instructor.command(
    InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
  );
  await session.instructor.command({ type: "startRun" });
  await advanceClock(60_000);
}

/** A control panel page and its panel "Tasks". */
interface OpenedPanel {
  readonly panel: ControlPanelPage;
  readonly view: ScenarioViewPage;
}

/** Opens the panel "Tasks" of a panel page that follows the language it was given. */
async function openView(
  page: Page,
  session: TestSession,
  language: "en" | "cs" | "uk",
): Promise<OpenedPanel> {
  await page.setViewportSize(COMPACT);
  const panel = new ControlPanelPage(page);
  if (language === "cs") {
    await panel.useCzech();
  }
  await panel.open(session.sessionId, session.instructorToken);
  const view = new ScenarioViewPage(page);
  await view.openPanel();
  return { panel, view };
}

/**
 * Shows the chronology of the debriefing of a panel page and expects the row `text` to be there, or
 * not (the run screen has no run log, MX-25); then the panel "Tasks" is shown again.
 */
async function expectChronologyRow(
  opened: OpenedPanel,
  page: Page,
  text: RegExp,
  present = true,
): Promise<void> {
  const debriefing = new DebriefingPage(page);
  await debriefing.openFrame();
  await debriefing.showChronology();
  if (present) {
    await expect(debriefing.entry(text)).toBeVisible();
  } else {
    await expect(debriefing.entry(text)).toHaveCount(0);
  }
  await new ControlPanelPage(page).backToRun().click();
  await opened.view.openPanel();
}

test.describe("scenario languages", () => {
  test("MX-25 plays a scenario in English, switches to Czech and back without a reload, and a second instructor in Czech sees its own texts at the same time", async ({
    page,
    context,
    session,
    serverControl,
  }) => {
    test.setTimeout(180_000);
    await playScenario(session, (ms) => serverControl.advanceClock(ms));
    const english = await openView(page, session, "en");
    const secondPage = await context.newPage();
    const czech = await openView(secondPage, session, "cs");
    await page.evaluate((name: string): void => {
      Reflect.set(window, name, true);
    }, MARKER);

    // The same scenario, each instructor in its own language, at the same time.
    await expect(
      english.view.region().getByRole("heading", { level: 2, name: /^Scenario · ALS adult$/u }),
    ).toBeVisible();
    await expect(
      czech.view.region().getByRole("heading", { level: 2, name: /^Scénář · ALS dospělý$/u }),
    ).toBeVisible();
    await expect(english.view.card("VF – cycle 1")).toContainText("Current phase");
    await expect(czech.view.card("VF – 1. cyklus")).toContainText("Aktuální fáze");
    await expect(
      english.view.row("Start chest compressions and ventilation 30:2, not done"),
    ).toBeVisible();
    await expect(
      czech.view.row("Zahájit stlačování hrudníku a ventilaci 30:2, neprovedeno"),
    ).toBeVisible();

    // A change of the scenario reaches both of them in their own language.
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "goToPhase", phaseId: "vf-second-cycle" }),
    );
    await expect(english.view.card("VF – cycle 2")).toContainText("Current phase");
    await expect(czech.view.card("VF – 2. cyklus")).toContainText("Aktuální fáze");
    await expectChronologyRow(english, page, /Scenario: phase VF – cycle 2/u);
    await expectChronologyRow(czech, secondPage, /Scénář: fáze VF – 2\. cyklus/u);

    // The first instructor switches to Czech in the middle of the run: same phase, other words.
    await english.panel.closeDialogs();
    await english.panel.chooseLanguage("cs");
    await english.view.openPanel();
    await expect(
      english.view.region().getByRole("heading", { level: 2, name: /^Scénář · ALS dospělý$/u }),
    ).toBeVisible();
    await expect(english.view.card("VF – 2. cyklus")).toContainText("Aktuální fáze");
    await expect(english.view.card("VF – 1. cyklus")).toBeVisible();
    await expect(english.view.phase(/^2\. VF – 2\. cyklus/u)).toHaveAttribute(
      "aria-current",
      "step",
    );
    await expect(
      english.view.row("Zahájit stlačování hrudníku a ventilaci 30:2, neprovedeno"),
    ).toBeVisible();
    await expectChronologyRow(english, page, /Scénář: fáze VF – 2\. cyklus/u);
    await expectChronologyRow(english, page, /Scenario: phase VF – cycle 2/u, false);

    // The next change arrives in Czech for both, and the English words are gone.
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "goToPhase", phaseId: "vf-after-third-shock" }),
    );
    await expect(english.view.card("VF po 3. výboji")).toContainText("Aktuální fáze");
    await expect(czech.view.card("VF po 3. výboji")).toContainText("Aktuální fáze");

    // And back to English, still on the same page that was never reloaded.
    await english.panel.closeDialogs();
    await english.panel.chooseLanguage("en");
    await english.view.openPanel();
    await expect(
      english.view.region().getByRole("heading", { level: 2, name: /^Scenario · ALS adult$/u }),
    ).toBeVisible();
    await expect(english.view.card("VF after the 3rd shock")).toContainText("Current phase");
    await expect(
      english.view.row("Start chest compressions and ventilation 30:2, not done"),
    ).toBeVisible();
    await expectChronologyRow(english, page, /Scenario: phase VF after the 3rd shock/u);
    await expect(czech.view.card("VF po 3. výboji")).toContainText("Aktuální fáze");
    expect(await page.evaluate((name: string): unknown => Reflect.get(window, name), MARKER)).toBe(
      true,
    );

    // The same page switches to Ukrainian in the middle of the run, the Czech instructor is not
    // disturbed.
    await english.panel.closeDialogs();
    await english.panel.chooseLanguage("uk");
    await english.view.openPanel();
    await expect(
      english.view
        .region()
        .getByRole("heading", { level: 2, name: /^Сценарій · ALS у дорослого$/u }),
    ).toBeVisible();
    await expect(english.view.card("ФШ після 3-го розряду")).toContainText("Поточна фаза");
    await expect(
      english.view.row(/^Розпочати компресії грудної клітки та вентиляцію 30:2/u),
    ).toBeVisible();
    await expectChronologyRow(english, page, /Сценарій: фаза ФШ після 3-го розряду/u);
    await expect(czech.view.card("VF po 3. výboji")).toContainText("Aktuální fáze");
    await english.panel.closeDialogs();
    await english.panel.chooseLanguage("en");
    await english.view.openPanel();
    await expect(english.view.card("VF after the 3rd shock")).toContainText("Current phase");
    expect(await page.evaluate((name: string): unknown => Reflect.get(window, name), MARKER)).toBe(
      true,
    );
  });
});
