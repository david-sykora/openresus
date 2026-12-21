import { join } from "node:path";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { PreparationPage } from "../pages/preparation.page.js";
import { RunPage } from "../pages/run.page.js";
import { ScenarioViewPage } from "../pages/scenario-view.page.js";
import { joinB8, startSession } from "../support/monitor-b8-steps.js";

import type { TestSession } from "../fixtures/test.js";
import type { Locator, Page } from "@playwright/test";

const REPOSITORY_ROOT = join(import.meta.dirname, "..", "..");
const MINIMAL = join(REPOSITORY_ROOT, "docs", "scenarios", "examples", "import-minimal.yaml");
const PRESETS = join(REPOSITORY_ROOT, "docs", "scenarios", "examples", "import-presets.yaml");
const FIXTURES = join(REPOSITORY_ROOT, "e2e", "fixtures", "scenario-import");
const INVALID_PHASES = join(FIXTURES, "invalid-phases.yaml");
const INVALID_YAML = join(FIXTURES, "invalid-yaml.yaml");
const NEEDS_SHOCK = join(FIXTURES, "needs-shock.yaml");
const WITH_WARNING = join(FIXTURES, "with-warning.yaml");

const PHONE = { width: 390, height: 844 } as const;
const NARROW = { width: 360, height: 740 } as const;
const COMPACT = { width: 1180, height: 820 } as const;

/** The least height of a row and of a target (UI-23, SI-60). */
const TARGET_PX = 44;

/** A file name that does not fit in a row of a 360 px window (SI-63). */
const LONG_FILE_NAME = `${"a-very-long-name-of-a-scenario-file-".repeat(4)}.yaml`;

/** The server stores and the card shows the first 120 characters of a name. */
const SHOWN_FILE_NAME = LONG_FILE_NAME.slice(0, 120);

/** The addresses of the three links (SI-72). */
const FORMAT_URL = "https://github.com/david-sykora/openresus/blob/main/docs/scenarios/format.md";
const PROMPT_URL = `${FORMAT_URL}#generate-a-scenario-with-a-language-model`;
const PATTERNS_URL = "https://github.com/david-sykora/openresus/tree/main/scenarios";

/** The texts of the three links in each language (SI-74). */
const LINK_TEXTS = [
  ["en", ["File format", "Built-in scenarios as patterns", "Prompt for a language model"]],
  ["cs", ["Formát souboru", "Vestavěné scénáře jako vzor", "Prompt pro jazykový model"]],
  ["uk", ["Формат файлу", "Вбудовані сценарії як зразок", "Промпт для мовної моделі"]],
] as const;

/** The height and the width of a visible element, in CSS pixels. */
interface Size {
  readonly height: number;
  readonly width: number;
}

async function sizeOf(locator: Locator): Promise<Size> {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error("The element has no box.");
  }
  return { height: box.height, width: box.width };
}

/** The setup of the session open on `page`, in the preparation. */
async function openSetup(page: Page, session: TestSession): Promise<PreparationPage> {
  await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
  const preparation = new PreparationPage(page);
  await expect(preparation.heading()).toBeVisible();
  return preparation;
}

/** Whether the document or the page of the setup scrolls sideways (SX-71). */
async function scrollsSideways(page: Page): Promise<boolean> {
  return page.evaluate((): boolean => {
    const setup = document.querySelector("[data-region='setup']");
    return (
      document.documentElement.scrollWidth > window.innerWidth ||
      (setup !== null && setup.scrollWidth > setup.clientWidth)
    );
  });
}

test.describe("the import of a scenario file in the setup", () => {
  test("SI-60 SI-62 SI-63 SI-64 SI-67 on a phone a valid Czech-only file is chosen at once and shown with its file name, the extended preview, the languages and the note", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    const preparation = await openSetup(page, session);
    await preparation.openScenario();
    const block = preparation.importBlock();
    await expect(block).toBeVisible();
    await expect(block.getByRole("heading", { level: 3 })).toHaveText("Custom scenario");
    await expect(preparation.dropArea()).toHaveCount(0);
    expect((await sizeOf(preparation.uploadButton())).height).toBeGreaterThanOrEqual(TARGET_PX);

    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().endsWith("/scenario-import")) {
        posts.push(request.url());
      }
    });
    await preparation.importFile(MINIMAL);
    const card = preparation.importedCard();
    await expect(card).toBeVisible();
    await expect(card).toBeFocused();
    expect(posts).toHaveLength(1);
    await expect(card.getByRole("heading", { level: 3 })).toHaveText("Ukázkový scénář");
    await expect(card.getByText("import-minimal.yaml")).toBeVisible();
    await expect(preparation.reuploadButton()).toBeVisible();
    await expect(preparation.previewToggle()).toHaveAttribute("aria-expanded", "true");
    await expect(
      card.getByText("Languages in the file: Czech. In English and Ukrainian the texts"),
    ).toBeVisible();
    await expect(
      card.getByText("OpenResus checks only the format of an uploaded scenario"),
    ).toBeVisible();
    await expect(
      card.getByRole("heading", { level: 4, name: /^Phases and transitions · 1/u }),
    ).toBeVisible();
    await expect(preparation.guideLinks()).toHaveCount(0);
    expect(await scrollsSideways(page)).toBe(false);
    const server = session.instructor.eventsOfType("scenarioImported");
    expect(server).toHaveLength(1);
  });

  test("SI-71 SI-73 the three links stand under the upload button, open the pages in a new tab and are reached by the Tab key after the button", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    const preparation = await openSetup(page, session);
    await preparation.openScenario();
    const links = preparation.guideLinks().getByRole("link");
    await expect(links).toHaveText([
      "File format",
      "Built-in scenarios as patterns",
      "Prompt for a language model",
    ]);
    const hrefs = [FORMAT_URL, PATTERNS_URL, PROMPT_URL];
    for (const [index, href] of hrefs.entries()) {
      const link = preparation.guideLink(index);
      await expect(link).toHaveAttribute("href", href);
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
      expect((await sizeOf(link)).height).toBeGreaterThanOrEqual(TARGET_PX);
    }
    const button = await sizeOf(preparation.uploadButton());
    const buttonBox = await preparation.uploadButton().boundingBox();
    const linkBox = await preparation.guideLink(0).boundingBox();
    expect(linkBox?.y ?? 0).toBeGreaterThan((buttonBox?.y ?? 0) + button.height - 1);

    await preparation.uploadButton().focus();
    await page.keyboard.press("Tab");
    await expect(preparation.guideLink(0)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(preparation.guideLink(1)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(preparation.guideLink(2)).toBeFocused();
  });

  test("SI-71 SI-73 SI-74 a link opens its page in a new tab and the setup stays", async ({
    page,
    session,
    context,
  }) => {
    await page.setViewportSize(PHONE);
    const preparation = await openSetup(page, session);
    await preparation.openScenario();
    // The pages are on another host: the test answers the request itself and never reaches it.
    await context.route("https://github.com/**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "<title>repository</title>" }),
    );
    const opened = context.waitForEvent("page");
    await preparation.guideLink(0).click();
    const tab = await opened;
    expect(tab.url()).toBe(FORMAT_URL);
    await tab.close();
    await expect(preparation.guideLinks()).toBeVisible();
  });

  for (const [language, texts] of LINK_TEXTS) {
    test(`SI-71 SI-74 at 360 px the links wrap and the page does not scroll sideways (${language})`, async ({
      page,
      session,
    }) => {
      await page.setViewportSize(NARROW);
      const panel = new ControlPanelPage(page);
      if (language === "cs") {
        await panel.useCzech();
      } else if (language === "uk") {
        await panel.useUkrainian();
      }
      const preparation = await openSetup(page, session);
      await preparation.openScenario();
      await expect(preparation.guideLinks().getByRole("link")).toHaveText([...texts]);
      for (let index = 0; index < 3; index += 1) {
        const link = preparation.guideLink(index);
        await link.scrollIntoViewIfNeeded();
        expect((await sizeOf(link)).height).toBeGreaterThanOrEqual(TARGET_PX);
      }
      expect(await scrollsSideways(page)).toBe(false);
      // The block with the error block of a file with problems, in the same language (SI-65).
      await preparation.importFile(INVALID_PHASES);
      await expect(preparation.importAlert()).toBeVisible();
      await expect(preparation.guideLinks().getByRole("link")).toHaveText([...texts]);
      await preparation.guideLink(2).scrollIntoViewIfNeeded();
      expect(await scrollsSideways(page)).toBe(false);
    });
  }

  test("SI-64 a warning of the file is said in a note with the number and the title of the phase, and the file can still be run", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    const preparation = await openSetup(page, session);
    await preparation.openScenario();
    await preparation.importFile(WITH_WARNING);
    const card = preparation.importedCard();
    await expect(card).toBeVisible();
    const note = card.getByRole("note");
    await expect(note).toContainText("Warnings · the scenario can be run");
    await expect(note).toContainText(
      "Phase 2 “Nedostupná fáze” cannot be reached from the first phase.",
    );
    expect(session.instructor.eventsOfType("scenarioImported")).toHaveLength(1);
    await preparation.openControl().click();
    await expect(preparation.startRun()).toBeVisible();
  });

  test("SI-61 SI-62 from --split the button stands in a drop area, a file chosen in it is imported and the hint stays", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(COMPACT);
    const preparation = await openSetup(page, session);
    await preparation.openScenario();
    const area = preparation.dropArea();
    await expect(area).toBeVisible();
    await expect(area.getByText("Drop a .yaml file here")).toBeVisible();
    await expect(preparation.pickFileButton()).toBeVisible();
    await expect(preparation.uploadButton()).toHaveCount(0);
    await expect(area).toHaveCSS("outline-style", "dashed");
    // The row of links stands under the drop area and not in it, and the area keeps its height (SI-71).
    await expect(preparation.guideLinks().getByRole("link")).toHaveCount(3);
    await expect(area.getByRole("link")).toHaveCount(0);
    const areaBox = await area.boundingBox();
    const rowBox = await preparation.guideLinks().boundingBox();
    expect(rowBox?.y ?? 0).toBeGreaterThanOrEqual((areaBox?.y ?? 0) + (areaBox?.height ?? 0));
    // The height of the area is the same with the row of links taken out of the layout.
    const withLinks = (await sizeOf(area)).height;
    await page.addStyleTag({ content: "[data-testid='scenario-import-links'] { display: none; }" });
    await expect(preparation.guideLinks()).toBeHidden();
    expect((await sizeOf(area)).height).toBe(withLinks);
    await preparation.importFile(MINIMAL);
    await expect(preparation.importedCard()).toBeVisible();
    await expect(preparation.importedCard().getByText("import-minimal.yaml")).toBeVisible();
  });

  test("SI-65 an invalid file shows its problems with paths in place, changes nothing and 'Choose another file' retries", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(NARROW);
    const preparation = await openSetup(page, session);
    await preparation.openScenario();
    await preparation.importFile(INVALID_PHASES);
    const alert = preparation.importAlert();
    await expect(alert).toBeVisible();
    await expect(alert).toBeFocused();
    await expect(alert).toContainText("The file cannot be used");
    await expect(alert).toContainText("invalid-phases.yaml has 2 errors");
    await expect(alert.getByRole("listitem")).toHaveCount(2);
    await expect(alert).toContainText("the rhythm “no-such-rhythm” does not exist");
    await expect(alert).toContainText("phases.0.patient.rhythmId");
    await expect(alert).toContainText("phases.0.transitions.0.to");
    await expect(preparation.uploadButton()).toHaveCount(0);
    await expect(preparation.chosenSection()).toHaveCount(0);
    await expect(preparation.importedCard()).toHaveCount(0);
    expect(session.instructor.eventsOfType("scenarioImported")).toHaveLength(0);
    expect(await scrollsSideways(page)).toBe(false);

    // A YAML error names the line and the column.
    await preparation.importFile(INVALID_YAML);
    await expect(preparation.importAlert()).toContainText(
      /Line 3, column 1: the file is not valid YAML\./u,
    );
    expect(await scrollsSideways(page)).toBe(false);

    // The retry with a valid file chooses it.
    await preparation.pickOtherButton().click();
    await preparation.importFile(MINIMAL);
    await expect(preparation.importedCard()).toBeVisible();
    await expect(preparation.importAlert()).toHaveCount(0);
  });

  test("SI-62 a file over 256 KiB is refused without a request", async ({ page, session }) => {
    await page.setViewportSize(PHONE);
    const preparation = await openSetup(page, session);
    await preparation.openScenario();
    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST") {
        posts.push(request.url());
      }
    });
    await preparation.importInput().setInputFiles({
      name: "big.yaml",
      mimeType: "application/x-yaml",
      buffer: Buffer.alloc(256 * 1024 + 1, "a"),
    });
    await expect(preparation.importAlert()).toHaveText("The file is larger than 256 KiB.");
    expect(posts.filter((url) => url.endsWith("/scenario-import"))).toHaveLength(0);
    await expect(preparation.uploadButton()).toBeVisible();
  });

  test("SI-66 a monitor that cannot send a shock is named when it cannot run the file, and nothing is chosen", async ({
    page,
    serverControl,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(PHONE);
    const started = await startSession(page, serverControl, false);
    await joinB8(page, started);
    await new ControlPanelPage(page).openSetup(
      started.created.sessionId,
      started.created.instructorToken,
    );
    const preparation = new PreparationPage(page);
    await expect(preparation.heading()).toBeVisible();
    await preparation.openScenario();
    await preparation.importFile(NEEDS_SHOCK);
    await expect(preparation.importAlert()).toHaveText(
      "The scenario from this file cannot run with the connected MonitorB8.",
    );
    await expect(preparation.importedCard()).toHaveCount(0);
    await expect(preparation.uploadButton()).toBeVisible();
    expect(started.instructor.eventsOfType("scenarioImported")).toHaveLength(0);
  });

  test("SI-67 after 'Change' the group 'Uploaded from a file' lists the import first and one tap chooses it again", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    const preparation = await openSetup(page, session);
    await preparation.openScenario();
    await preparation.importFile(MINIMAL);
    await expect(preparation.importedCard()).toBeVisible();

    await preparation.changeButton().click();
    const group = preparation.importedGroup();
    await expect(group).toHaveAttribute("aria-expanded", "true");
    await expect(group).toContainText("1 scenario");
    const first = await page.getByRole("heading", { level: 3 }).first().textContent();
    expect(first).toContain("Uploaded from a file");
    const row = preparation.scenarioRow("Ukázkový scénář");
    await expect(row).toContainText("Chosen");
    expect((await sizeOf(row)).height).toBeGreaterThanOrEqual(TARGET_PX);

    // A built-in scenario replaces it; the import stays in the group and one tap chooses it again.
    await preparation.scenarioSearch().fill("ALS adult");
    await preparation.scenarioRow("ALS adult").click();
    await expect(preparation.chosenScenario("ALS adult")).toBeVisible();
    await preparation.changeButton().click();
    await expect(preparation.importedGroup()).toBeVisible();
    await preparation.scenarioRow("Ukázkový scénář").click();
    await expect(preparation.importedCard()).toBeVisible();
    await expect(preparation.importedCard().getByText("import-minimal.yaml")).toBeVisible();
    expect(session.instructor.eventsOfType("scenarioImported")).toHaveLength(1);
  });

  test("SI-60 SI-67 the block and the group add below and above the categories: their cards and rows keep their sizes", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    const preparation = await openSetup(page, session);
    await preparation.openScenario();
    const toggle = preparation.categoryToggle(/^Cardiac arrest/u);
    await expect(toggle).toBeVisible();
    const before = await sizeOf(toggle);
    const rowBefore = await sizeOf(preparation.firstScenarioRow());
    expect(rowBefore.height).toBeGreaterThanOrEqual(TARGET_PX);

    await preparation.importFile(MINIMAL);
    await expect(preparation.importedCard()).toBeVisible();
    await preparation.changeButton().click();
    expect(await sizeOf(preparation.categoryToggle(/^Cardiac arrest/u))).toEqual(before);
    expect(await sizeOf(preparation.firstScenarioRow())).toEqual(rowBefore);
    expect(
      (await sizeOf(preparation.scenarioRow("Ukázkový scénář"))).height,
    ).toBeGreaterThanOrEqual(TARGET_PX);
  });

  test("SI-63 SI-65 at 360 px a long file name and the error block do not scroll sideways", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(NARROW);
    const preparation = await openSetup(page, session);
    await preparation.openScenario();
    const yaml = await import("node:fs/promises").then((fs) => fs.readFile(MINIMAL));
    await preparation.importInput().setInputFiles({
      name: LONG_FILE_NAME,
      mimeType: "application/x-yaml",
      buffer: yaml,
    });
    const card = preparation.importedCard();
    await expect(card).toBeVisible();
    await expect(card.getByText(SHOWN_FILE_NAME)).toBeVisible();
    expect(await scrollsSideways(page)).toBe(false);
    expect((await sizeOf(card.getByText(SHOWN_FILE_NAME))).height).toBeLessThanOrEqual(TARGET_PX);

    // "Upload again" with a file that has problems: the error block stands under the file row.
    await preparation.importInput().setInputFiles({
      name: LONG_FILE_NAME,
      mimeType: "application/x-yaml",
      buffer: Buffer.from("schemaVersion: 1\nschemaVersion: 2\n"),
    });
    await expect(card.getByRole("alert")).toContainText("has 1 error");
    await expect(card.getByRole("alert")).toContainText("not valid YAML");
    expect(await scrollsSideways(page)).toBe(false);
    await expect(card.getByRole("heading", { level: 3 })).toHaveText("Ukázkový scénář");
  });

  test("SI-68 SI-69 a run of an imported scenario with a phase change shows its phases and tasks in the panel and is marked 'from a file' in the debriefing", async ({
    page,
    session,
    serverControl,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(COMPACT);
    const preparation = await openSetup(page, session);
    await preparation.openScenario();
    await preparation.importFile(PRESETS);
    await expect(preparation.importedCard()).toBeVisible();
    await expect(preparation.importedCard().getByText("import-presets.yaml")).toBeVisible();
    await preparation.openControl().click();
    await preparation.startRun().click();
    await expect.poll(() => session.instructor.eventsOfType("startRun")).toHaveLength(1);

    const run = new RunPage(page);
    await expect(run.phaseStrip()).toBeVisible();
    await expect(run.phaseCard(/^1\. /u)).toHaveAttribute("aria-current", "step");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sada předvoleb pacienta");

    const view = new ScenarioViewPage(page);
    await view.openPanel();
    await expect(view.row(/Zhodnotit pacientku postupem ABCDE/u)).toBeVisible();
    await run.closeTasks();

    // The phase change: the second preset by a jump from the strip, confirmed in the dialog.
    await view.phase(/^2\. Tachykardie/u).click();
    await view.jumpDialog().getByRole("button", { name: "Go" }).click();
    await expect
      .poll(() => session.instructor.eventsOfType("scenarioPhaseEntered"))
      .toHaveLength(2);
    await expect(view.phase(/^2\. Tachykardie/u)).toHaveAttribute("aria-current", "step");
    await expect.poll(() => session.instructor.snapshot()?.rhythm.id).toBe("sinus-tachycardia");

    await session.instructor.command({ type: "endRun" });
    await serverControl.advanceClock(1_000);
    const debriefing = new DebriefingPage(page);
    await debriefing.openFrame();
    await expect(debriefing.region().getByText("from a file · import-presets.yaml")).toBeVisible();
    await debriefing.showChronology();
    await expect(debriefing.entry("Scenario imported from file import-presets.yaml")).toBeVisible();
  });
});
