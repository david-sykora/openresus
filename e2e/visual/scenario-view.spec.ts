import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { ScenarioViewPage } from "../pages/scenario-view.page.js";
import { ThemePage } from "../pages/theme.page.js";
import {
  APP_SCREENSHOT_SIZES,
  expectAppScreenshot,
  requireVisualContainer,
} from "./visual-support.js";

import type { TestSession } from "../fixtures/test.js";
import type { ThemeName } from "../pages/theme.page.js";
import type { ServerControl } from "../support/server-control.js";
import type { AppScreenshotSize } from "./visual-support.js";

test.beforeEach(() => {
  requireVisualContainer();
});

const PHONE = { width: 390, height: 844 } as const;

/**
 * The state of the SV baselines: `als-adult` in English (the language of the end-to-end browser),
 * the run 90 s old, the first task ticked and the scenario in its second phase, so the view has a
 * current card, a past card with the tasks that are open, and the groups of extra tasks. Every step
 * moves the session time by explicit steps.
 */
async function prepareScenarioRun(
  session: TestSession,
  serverControl: ServerControl,
): Promise<void> {
  const { instructor } = session;
  await instructor.command(
    InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
  );
  await instructor.command({ type: "startRun" });
  await serverControl.advanceClock(20_000);
  await instructor.command(
    InstructorCommandSchema.parse({ type: "markCriterion", criterionId: "start-cpr", mark: "met" }),
  );
  await serverControl.advanceClock(40_000);
  await instructor.command(
    InstructorCommandSchema.parse({ type: "goToPhase", phaseId: "vf-second-cycle" }),
  );
  await serverControl.advanceClock(30_000);
}

async function openView(
  page: Parameters<typeof expectAppScreenshot>[0],
  session: TestSession,
  size: AppScreenshotSize,
  theme: ThemeName,
  czech = false,
): Promise<ScenarioViewPage> {
  const panel = new ControlPanelPage(page);
  if (czech) {
    await panel.useCzech();
  }
  await new ThemePage(page).useStored(theme);
  await page.setViewportSize(size);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  const view = new ScenarioViewPage(page);
  await view.openPanel();
  return view;
}

const THEMES: readonly ThemeName[] = ["light", "dark"];
const WIDE_SIZES: readonly AppScreenshotSize[] = [
  APP_SCREENSHOT_SIZES.compact,
  APP_SCREENSHOT_SIZES.large,
];

for (const theme of THEMES) {
  for (const size of WIDE_SIZES) {
    const label = `${theme} ${String(size.width)}x${String(size.height)}`;
    test(`SV-01 SV-03 the panel Tasks matches the baseline: the current phase, a past phase with its open tasks, the extra groups (${label})`, async ({
      page,
      session,
      serverControl,
    }) => {
      test.setTimeout(120_000);
      await prepareScenarioRun(session, serverControl);
      const view = await openView(page, session, size, theme);
      await expect(view.card("VF – cycle 2")).toContainText("Current phase");
      await expect(view.card("VF – cycle 1")).toBeVisible();
      await expect(view.card("Communication")).toBeVisible();
      await expect(view.endButton()).toBeInViewport({ ratio: 1 });
      await expectAppScreenshot(page, `scenario-view-auto-${theme}`, size);
    });

    test(`SV-01 SV-02 the panel Tasks with a proposal of the ask mode matches the baseline (${label})`, async ({
      page,
      session,
      serverControl,
    }) => {
      test.setTimeout(120_000);
      await prepareScenarioRun(session, serverControl);
      await session.instructor.command({ type: "setTransitionMode", mode: "ask" });
      await session.instructor.command(
        InstructorCommandSchema.parse({ type: "goToPhase", phaseId: "vf-first-cycle" }),
      );
      await serverControl.advanceClock(301_000);
      const view = await openView(page, session, size, theme);
      const proposal = page.locator("[data-kind='proposal']").first();
      await expect(proposal).toBeVisible();
      await expect(proposal.getByRole("button", { name: "Confirm" })).toBeInViewport({
        ratio: 1,
      });
      await expect(view.mode("Ask")).toBeChecked();
      await expectAppScreenshot(page, `scenario-view-proposal-${theme}`, size);
    });

    test(`SV-01 the panel Tasks of an ended scenario matches the baseline (${label})`, async ({
      page,
      session,
      serverControl,
    }) => {
      test.setTimeout(120_000);
      await prepareScenarioRun(session, serverControl);
      await session.instructor.command({ type: "endScenario" });
      const view = await openView(page, session, size, theme);
      await expect(view.region().getByText("ended", { exact: true })).toBeVisible();
      await expect(view.endButton()).toHaveCount(0);
      await expectAppScreenshot(page, `scenario-view-ended-${theme}`, size);
    });
  }

  test(`SV-01 DB-04 the panel Tasks on the phone matches the baseline and has no horizontal scroll (${theme} 390x844)`, async ({
    page,
    session,
    serverControl,
  }) => {
    test.setTimeout(120_000);
    await prepareScenarioRun(session, serverControl);
    const view = await openView(page, session, PHONE, theme);
    await expect(view.card("VF – cycle 2")).toBeVisible();
    expect(
      await page.evaluate((): number => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(PHONE.width);
    await expectAppScreenshot(page, `scenario-view-auto-${theme}`, PHONE);
  });
}

test("the panel Tasks in Czech matches the baseline: every scenario text is Czech (light 1180x820)", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await prepareScenarioRun(session, serverControl);
  const view = await openView(page, session, APP_SCREENSHOT_SIZES.compact, "light", true);
  await expect(view.card("VF – 2. cyklus")).toContainText("Aktuální fáze");
  await expect(view.card("VF – 1. cyklus")).toBeVisible();
  await expect(view.card("Komunikace")).toBeVisible();
  await expectAppScreenshot(page, "scenario-view-auto-cs-light", APP_SCREENSHOT_SIZES.compact);
});

for (const size of [APP_SCREENSHOT_SIZES.compact, PHONE] as const) {
  test(`the panel Tasks in Ukrainian matches the baseline: every scenario text is Ukrainian (light ${String(size.width)}x${String(size.height)})`, async ({
    page,
    session,
    serverControl,
  }) => {
    test.setTimeout(120_000);
    await prepareScenarioRun(session, serverControl);
    const panel = new ControlPanelPage(page);
    await panel.useUkrainian();
    const view = await openView(page, session, size, "light");
    await expect(view.card("ФШ – цикл 2")).toContainText("Поточна фаза");
    await expect(view.card("ФШ – цикл 1")).toBeVisible();
    await expectAppScreenshot(page, "scenario-view-auto-uk-light", size);
  });
}
