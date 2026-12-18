import { RhythmIdSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { ThemePage } from "../pages/theme.page.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";
import { attachEverything } from "../support/journey-steps.js";
import { boxOf } from "../support/layout-checks.js";

import type { TestSession } from "../fixtures/test.js";
import type { DeskRowKey } from "../pages/patient-tab.page.js";
import type { PageBox } from "../support/layout-checks.js";
import type { ServerControl } from "../support/server-control.js";
import type { Locator, Page } from "@playwright/test";

/**
 * The spacing of the phone row of the mixing desk (MX-121..MX-129). Every distance is measured
 * between border boxes with a tolerance of 0.5 px; a row is the channel below 700 px (MX-46).
 */
const PHONE = { width: 390, height: 844 } as const;
const NARROW = { width: 320, height: 700 } as const;
const LAST_PHONE = { width: 699, height: 844 } as const;
const COLUMN_COMPACT = { width: 1180, height: 820 } as const;
const COLUMN_NARROW = { width: 700, height: 900 } as const;

const TOLERANCE = 0.5;

/** The hairline of a row and the frame of a row with a draft, in px. */
const HAIRLINE = 1;
const DRAFT_FRAME = 2;
/** The padding of the row: 4 px above and below and 6 px at the sides. */
const PADDING_BLOCK = 4;
const PADDING_INLINE = 6;
/** The gaps of the row: between the parts of the list, of the head and of a line. */
const GAP_BLOCK = 4;
const GAP_HEAD = 8;
const GAP_LINE = 6;
/** The sizes that stay (MX-127). */
const TARGET = 44;
const SENSOR_WIDTH = 88;
const SENSOR_HEIGHT = 56;
/** The width the row takes besides the fader of a line without a letter: border, padding, − and +, two line gaps (MX-127). */
const FADER_BOX_TAKES = 2 * HAIRLINE + 2 * PADDING_INLINE + 2 * TARGET + 2 * GAP_LINE;

/**
 * The reference geometry at 390 x 844, HR with a note of one line: where the name row and the note
 * stand below the top of the sensor card (MX-122), the width of the row and the width of the fader
 * box of HR (the row width less 130 px; MX-127 makes the box 16 px wider).
 */
const REFERENCE_NAME_ROW_BELOW_CARD_TOP = 6.79;
const REFERENCE_NOTE_BELOW_CARD_TOP = 34.79;
const REFERENCE_ROW_WIDTH_PHONE = 358;
const REFERENCE_FADER_BOX_WIDTH_PHONE = 228;

/** The rows of the desk in the order they stand in. */
const ALL_ROWS: readonly DeskRowKey[] = ["hr", "spo2", "bp", "etco2", "rr", "temperature"];

/** What a row looks like in a state: the frame of a draft, its lines of faders and whether it offers "Force value". */
interface RowShape {
  readonly draft: boolean;
  readonly lines: number;
  readonly force: boolean;
}

function right(box: PageBox): number {
  return box.x + box.width;
}

function bottom(box: PageBox): number {
  return box.y + box.height;
}

/** Fails unless `actual` is `expected` within the tolerance; the message says what was measured. */
function near(actual: number, expected: number, what: string): void {
  expect(
    Math.abs(actual - expected),
    `${what}: ${actual.toFixed(2)} instead of ${expected.toFixed(2)}`,
  ).toBeLessThanOrEqual(TOLERANCE);
}

/** The boxes of every element a locator matches, in document order. */
async function boxesOf(locator: Locator): Promise<readonly PageBox[]> {
  return Promise.all((await locator.all()).map((item) => boxOf(item)));
}

/** The first box of a list that must have one. */
function firstOf(boxes: readonly PageBox[], what: string): PageBox {
  const [first] = boxes;
  if (first === undefined) {
    throw new Error(`No box for ${what}`);
  }
  return first;
}

/** The last box of a list that must have one. */
function lastOf(boxes: readonly PageBox[], what: string): PageBox {
  const last = boxes.at(-1);
  if (last === undefined) {
    throw new Error(`No box for ${what}`);
  }
  return last;
}

/** The shape of a row as the page shows it, for a check that must not guess it. */
async function shapeOf(patient: PatientTabPage, key: DeskRowKey): Promise<RowShape> {
  const row = patient.deskRow(key);
  return {
    draft: (await row.getAttribute("data-draft")) !== null,
    lines: await patient.faderBoxes(key).count(),
    force: (await patient.forceButton(row).count()) > 0,
  };
}

/** The distance of the content of a row from its outer edge. */
interface Insets {
  readonly inline: number;
  readonly block: number;
}

/** The frame and the padding of a row: its border plus the padding (MX-121). */
function insets(draft: boolean): Insets {
  const frame = draft ? DRAFT_FRAME : HAIRLINE;
  return { inline: frame + PADDING_INLINE, block: frame + PADDING_BLOCK };
}

/** MX-121: the offsets of the sensor card, the value button, every + and the last line from the outer edges of the row. */
async function expectCardPadding(patient: PatientTabPage, key: DeskRowKey): Promise<void> {
  const shape = await shapeOf(patient, key);
  const inset = insets(shape.draft);
  const row = await boxOf(patient.deskRow(key));
  const sensor = await boxOf(patient.rowPart(key, "sensor"));
  const value = await boxOf(patient.rowPart(key, "value"));
  near(sensor.x - row.x, inset.inline, `${key}: the sensor card from the left edge`);
  near(sensor.y - row.y, inset.block, `${key}: the sensor card from the top edge`);
  near(right(row) - right(value), inset.inline, `${key}: the value button from the right edge`);
  for (const plus of await boxesOf(patient.increaseButtons(key))) {
    near(right(row) - right(plus), inset.inline, `${key}: a + from the right edge`);
  }
  const lines = await boxesOf(patient.rowLines(key));
  near(
    bottom(row) - bottom(lastOf(lines, `${key}: the last line`)),
    inset.block,
    `${key}: the last line from the bottom edge`,
  );
}

/** MX-122: 4 px between the head and the first line, between two lines and between the last line and "Force value". */
async function expectVerticalGaps(patient: PatientTabPage, key: DeskRowKey): Promise<void> {
  const head = await Promise.all(
    (["sensor", "nameRow", "value", "note"] as const).map((part) =>
      boxOf(patient.rowPart(key, part)),
    ),
  );
  const headBottom = Math.max(...head.map((box) => bottom(box)));
  const lines = await boxesOf(patient.rowLines(key));
  near(
    firstOf(lines, `${key}: the first line`).y - headBottom,
    GAP_BLOCK,
    `${key}: the head to the first line`,
  );
  for (const [index, line] of lines.entries()) {
    const before = lines[index - 1];
    if (before !== undefined) {
      near(line.y - bottom(before), GAP_BLOCK, `${key}: line ${String(index)} to the line above`);
    }
  }
}

/** MX-123: 8 px between the sensor card and the name row and between the name row and the value button. */
async function expectHeadGaps(patient: PatientTabPage, key: DeskRowKey): Promise<void> {
  const sensor = await boxOf(patient.rowPart(key, "sensor"));
  const nameRow = await boxOf(patient.rowPart(key, "nameRow"));
  const value = await boxOf(patient.rowPart(key, "value"));
  near(sensor.width, SENSOR_WIDTH, `${key}: the sensor card is 88 px wide`);
  near(nameRow.x - right(sensor), GAP_HEAD, `${key}: the sensor card to the name row`);
  near(value.x - right(nameRow), GAP_HEAD, `${key}: the name row to the value button`);
}

/** MX-124: 6 px between the parts of a line; a line without − and + spans the width of the content. */
async function expectLineGaps(patient: PatientTabPage, key: DeskRowKey): Promise<void> {
  const shape = await shapeOf(patient, key);
  const inset = insets(shape.draft);
  const row = await boxOf(patient.deskRow(key));
  const lines = patient.rowLines(key);
  for (const [index, line] of (await lines.all()).entries()) {
    const parts = await boxesOf(patient.lineParts(line));
    if (shape.force && index === shape.lines) {
      continue;
    }
    for (const [place, part] of parts.entries()) {
      const before = parts[place - 1];
      if (before !== undefined) {
        near(
          part.x - right(before),
          GAP_LINE,
          `${key}: line ${String(index)} part ${String(place)}`,
        );
      }
    }
    if (shape.force) {
      // No − and +: the line is the fader, with the letter S or D before it in NIBP, across the
      // content width.
      near(
        firstOf(parts, `${key}: the first part`).x - row.x,
        inset.inline,
        `${key}: the line starts at the content edge`,
      );
      near(
        right(row) - right(lastOf(parts, `${key}: the fader`)),
        inset.inline,
        `${key}: the fader ends at the content edge`,
      );
      expect(await patient.decreaseButtons(key).count(), `${key}: no − with the button`).toBe(0);
    }
  }
}

/** MX-125: the height of a row (the frame and the padding twice, the head, and every line and the button with its gap). */
function rowHeight(shape: RowShape): number {
  const frame = shape.draft ? DRAFT_FRAME : HAIRLINE;
  const lines = shape.lines + (shape.force ? 1 : 0);
  return 2 * (frame + PADDING_BLOCK) + SENSOR_HEIGHT + lines * (GAP_BLOCK + TARGET);
}

/** Every distance of MX-121..MX-125 of one row in the state it is in, and its height. */
async function expectRowSpacing(
  patient: PatientTabPage,
  key: DeskRowKey,
  expected: RowShape,
): Promise<void> {
  expect(await shapeOf(patient, key), `${key}: the state of the row`).toEqual(expected);
  await expectCardPadding(patient, key);
  await expectVerticalGaps(patient, key);
  await expectHeadGaps(patient, key);
  await expectLineGaps(patient, key);
  near(
    (await boxOf(patient.deskRow(key))).height,
    rowHeight(expected),
    `${key}: the height of the row`,
  );
}

/** The shape of every row of a desk in the plain state: NIBP has two lines, every other row one. */
function plainShape(key: DeskRowKey, draft = false): RowShape {
  return { draft, lines: key === "bp" ? 2 : 1, force: false };
}

/** A window size in CSS px. */
interface WindowSize {
  readonly width: number;
  readonly height: number;
}

interface DeskLook {
  readonly size: WindowSize;
  readonly language?: "uk";
  readonly theme?: "dark";
}

/** Opens the run screen with everything attached at a size, in a look, and shows the desk. */
async function openDesk(
  page: Page,
  session: TestSession,
  look: DeskLook = { size: PHONE },
): Promise<PatientTabPage> {
  await startAndAttach(session);
  return showDesk(page, session, look);
}

/** The run starts and everything is attached to the patient. */
async function startAndAttach(session: TestSession): Promise<void> {
  await session.instructor.command({ type: "startRun" });
  await attachEverything(session.instructor);
}

/** Opens the panel of a run that has started at a size, in a look, and shows the desk. */
async function showDesk(page: Page, session: TestSession, look: DeskLook): Promise<PatientTabPage> {
  const panel = new ControlPanelPage(page);
  if (look.language === "uk") {
    await panel.useUkrainian();
  }
  if (look.theme === "dark") {
    await new ThemePage(page).useStored("dark");
  }
  await page.setViewportSize(look.size);
  await panel.open(session.sessionId, session.instructorToken);
  const patient = new PatientTabPage(page);
  await patient.showScreen();
  await expect(patient.perfusionYes()).toBeVisible();
  return patient;
}

/** Lets the server tick once, so that the panel shows what a command changed. */
async function tick(serverControl: ServerControl): Promise<void> {
  await serverControl.advanceClock(PATIENT_TICK_MS);
}

/** "Prepare and send" with HR 120 and NIBP 110/70 drafted, the two rows with a frame (MX-55). */
async function draftHrAndNibp(patient: PatientTabPage): Promise<void> {
  await patient.chooseMode("prepare");
  await patient.draftBy("HR", "120");
  await patient.draftPressure("110", "70");
  await expect(patient.draftBar()).toContainText("2 unsent changes");
}

/** SpO2 and NIBP not measurable: the pressure is 40/20, so the two rows offer "Force value" (VO-03). */
async function offerForce(
  patient: PatientTabPage,
  session: TestSession,
  serverControl: ServerControl,
): Promise<void> {
  await session.instructor.command({
    type: "setVitals",
    vitals: { systolic: 40, diastolic: 20 },
    transitionMs: 0,
  });
  await expect
    .poll(async () => {
      await tick(serverControl);
      return patient.forceButton(patient.deskRow("spo2")).count();
    })
    .toBe(1);
}

test.describe("MX-121..MX-129 the spacing of the phone row of the mixing desk", () => {
  test("MX-121 at 390 x 844 the sensor card, the value button, every + and the last line stand 7 px from the sides and 5 px from the top and bottom of HR, SpO2, NIBP and RR", async ({
    page,
    session,
  }) => {
    const patient = await openDesk(page, session);
    for (const key of ["hr", "spo2", "bp", "rr"] as const) {
      await expectCardPadding(patient, key);
    }
  });

  test("MX-121 at 390 x 844 a row with a draft in 'Prepare and send' has its 2 px frame and the same padding: 8 px at the sides and 6 px above and below", async ({
    page,
    session,
  }) => {
    const patient = await openDesk(page, session);
    await draftHrAndNibp(patient);
    for (const key of ["hr", "bp"] as const) {
      await expect(patient.deskRow(key)).toHaveAttribute("data-draft", "");
      await expect(patient.deskRow(key)).toHaveCSS("border-top-width", "2px");
      await expect(patient.deskRow(key)).toHaveCSS("padding-top", "4px");
      await expect(patient.deskRow(key)).toHaveCSS("padding-left", "6px");
      await expectCardPadding(patient, key);
    }
    // The rows without a draft keep the hairline.
    await expect(patient.deskRow("spo2")).not.toHaveAttribute("data-draft");
    await expectCardPadding(patient, "spo2");
  });

  test("MX-122 at 390 x 844 the − of HR stands 4 px under the sensor card, the lines S and D of NIBP are 4 px apart and the name row and the note stand at their reference places", async ({
    page,
    session,
  }) => {
    const patient = await openDesk(page, session);
    const card = await boxOf(patient.rowPart("hr", "sensor"));
    const minus = await boxOf(patient.decreaseButtons("hr"));
    near(minus.y - bottom(card), GAP_BLOCK, "the − of HR under the sensor card");
    near(card.height, SENSOR_HEIGHT, "the head is as high as the sensor card");

    const minusS = await boxOf(patient.decreaseButtons("bp").nth(0));
    const minusD = await boxOf(patient.decreaseButtons("bp").nth(1));
    near(minusD.y - bottom(minusS), GAP_BLOCK, "the − of S to the − of D");
    const plusS = await boxOf(patient.increaseButtons("bp").nth(0));
    const plusD = await boxOf(patient.increaseButtons("bp").nth(1));
    near(plusD.y - bottom(plusS), GAP_BLOCK, "the + of S to the + of D");

    for (const key of ALL_ROWS) {
      await expectVerticalGaps(patient, key);
    }

    for (const key of ["hr", "bp"] as const) {
      const sensor = await boxOf(patient.rowPart(key, "sensor"));
      const nameRow = await boxOf(patient.rowPart(key, "nameRow"));
      const note = await boxOf(patient.rowPart(key, "note"));
      near(
        nameRow.y - sensor.y,
        REFERENCE_NAME_ROW_BELOW_CARD_TOP,
        `${key}: the name row below the card top`,
      );
      near(note.y - sensor.y, REFERENCE_NOTE_BELOW_CARD_TOP, `${key}: the note below the card top`);
      // No gap is added between the name row and the note: the note stands directly under the name
      // row.
      near(note.y - bottom(nameRow), 0, `${key}: the note under the name row`);
    }
  });

  test("MX-122 at 390 x 844 a row that offers 'Force value' has the button 4 px under the last line", async ({
    page,
    session,
    serverControl,
  }) => {
    const patient = await openDesk(page, session);
    await offerForce(patient, session, serverControl);
    for (const key of ["spo2", "bp"] as const) {
      const row = patient.deskRow(key);
      const button = await boxOf(patient.forceButton(row));
      const lines = await boxesOf(patient.rowLines(key));
      const fader = lastOf(await boxesOf(patient.faderBoxes(key)), `${key}: the last fader`);
      near(button.y - bottom(fader), GAP_BLOCK, `${key}: the button under the last fader`);
      expect(button.height, `${key}: the button is 44 px high`).toBeGreaterThanOrEqual(
        TARGET - TOLERANCE,
      );
      expect(lines.length, `${key}: the lines and the row of the button`).toBe(
        key === "bp" ? 3 : 2,
      );
      await expectVerticalGaps(patient, key);
    }
  });

  test("MX-123 at 390 x 844 the sensor card is 88 px wide and 8 px from the name row, which is 8 px from the value button, with the icon (HR) and without (SpO2)", async ({
    page,
    session,
  }) => {
    const patient = await openDesk(page, session);
    await expect(patient.advancedIcon("ecg")).toBeVisible();
    await expect(
      patient.deskRow("spo2").getByRole("button", { name: /^(Advanced|Pokročilé|Додатково): / }),
    ).toHaveCount(0);
    for (const key of ALL_ROWS) {
      await expectHeadGaps(patient, key);
      near(
        (await boxOf(patient.rowPart(key, "sensor"))).height,
        SENSOR_HEIGHT,
        `${key}: the sensor card`,
      );
    }
    // The icon stays at the end of the name row and the value at the right end of the head.
    const nameRow = await boxOf(patient.rowPart("hr", "nameRow"));
    const icon = await boxOf(patient.advancedIcon("ecg"));
    near(right(nameRow) - right(icon), 0, "the icon at the end of the name row");
  });

  test("MX-124 at 390 x 844 the parts of a line are 6 px apart: − fader + (HR), − S fader + (NIBP)", async ({
    page,
    session,
    serverControl,
  }) => {
    const patient = await openDesk(page, session);
    for (const key of ALL_ROWS) {
      await expectLineGaps(patient, key);
    }
    const line = patient.rowLines("hr").first();
    expect(await patient.lineParts(line).count()).toBe(3);
    const lineS = patient.rowLines("bp").first();
    expect(await patient.lineParts(lineS).count()).toBe(4);
    const [minus, letter, fader, plus] = await boxesOf(patient.lineParts(lineS));
    if (minus === undefined || letter === undefined || fader === undefined || plus === undefined) {
      throw new Error("A line of NIBP has four parts");
    }
    near(letter.x - right(minus), GAP_LINE, "the − to the letter S");
    near(fader.x - right(letter), GAP_LINE, "the letter S to the fader");
    near(plus.x - right(fader), GAP_LINE, "the fader to the +");

    // A row that offers "Force value" has the fader across the content width.
    await offerForce(patient, session, serverControl);
    for (const key of ["spo2", "bp"] as const) {
      await expectLineGaps(patient, key);
    }
  });

  test("MX-125 at 390 x 844 a row is 114 px high and NIBP 162 px, 116 px and 164 px with a draft, and a row that offers 'Force value' has one more gap and the 44 px button", async ({
    page,
    session,
    serverControl,
  }) => {
    const patient = await openDesk(page, session);
    for (const key of ALL_ROWS) {
      await expectRowSpacing(patient, key, plainShape(key));
      near(
        (await boxOf(patient.deskRow(key))).height,
        key === "bp" ? 162 : 114,
        `${key}: the height in the table`,
      );
    }
    await offerForce(patient, session, serverControl);
    near(
      (await boxOf(patient.deskRow("spo2"))).height,
      114 + GAP_BLOCK + TARGET,
      "SpO2 with the button",
    );
    near(
      (await boxOf(patient.deskRow("bp"))).height,
      162 + GAP_BLOCK + TARGET,
      "NIBP with the button",
    );
    for (const key of ["spo2", "bp"] as const) {
      await expectRowSpacing(patient, key, {
        draft: false,
        lines: key === "bp" ? 2 : 1,
        force: true,
      });
    }
  });

  test("MX-125 at 390 x 844 a row with a draft is 116 px high and NIBP 164 px", async ({
    page,
    session,
  }) => {
    const patient = await openDesk(page, session);
    await draftHrAndNibp(patient);
    await expectRowSpacing(patient, "hr", plainShape("hr", true));
    await expectRowSpacing(patient, "bp", plainShape("bp", true));
    near((await boxOf(patient.deskRow("hr"))).height, 116, "HR with a draft");
    near((await boxOf(patient.deskRow("bp"))).height, 164, "NIBP with a draft");
    await expectRowSpacing(patient, "spo2", plainShape("spo2"));
  });

  for (const size of [NARROW, LAST_PHONE]) {
    test(`MX-125 at ${String(size.width)} x ${String(size.height)} the offsets and gaps of every row are the same`, async ({
      page,
      session,
    }) => {
      const patient = await openDesk(page, session, { size });
      for (const key of ALL_ROWS) {
        await expectRowSpacing(patient, key, plainShape(key));
      }
    });
  }

  test("MX-125 at 390 x 844 in Ukrainian the offsets and gaps are the same", async ({
    page,
    session,
  }) => {
    const patient = await openDesk(page, session, { size: PHONE, language: "uk" });
    for (const key of ALL_ROWS) {
      await expectRowSpacing(patient, key, plainShape(key));
    }
  });

  test("MX-125 at 390 x 844 in the dark theme the offsets and gaps are the same", async ({
    page,
    session,
  }) => {
    const patient = await openDesk(page, session, { size: PHONE, theme: "dark" });
    for (const key of ALL_ROWS) {
      await expectRowSpacing(patient, key, plainShape(key));
    }
  });

  test("MX-125 at 390 x 844 a running trend on HR, a temperature sensor that is off and a rhythm without a pulse keep the spacing", async ({
    page,
    session,
    serverControl,
  }) => {
    const patient = await openDesk(page, session);
    await session.instructor.command({
      type: "setVitals",
      vitals: { hr: 140 },
      transitionMs: 30_000,
    });
    await expect
      .poll(async () => {
        await tick(serverControl);
        return patient.faderTarget("HR").count();
      })
      .toBe(1);
    await expect(patient.rowPart("hr", "note")).toHaveAttribute("data-kind", "trend");
    await expectRowSpacing(patient, "hr", plainShape("hr"));

    await session.instructor.command({
      type: "setAttachment",
      attachment: "tempProbe",
      value: false,
    });
    await expect
      .poll(async () => {
        await tick(serverControl);
        return session.instructor.snapshot()?.attachments.tempProbe;
      })
      .toBe(false);
    await expect(patient.rowPart("temperature", "note")).toHaveAttribute("data-kind", "sensorOff");
    await expectRowSpacing(patient, "temperature", plainShape("temperature"));

    await session.instructor.command({ type: "setRhythm", rhythmId: RhythmIdSchema.parse("vf") });
    await tick(serverControl);
    await expect(patient.perfusionNo()).toBeVisible();
    await expect(patient.rowPart("hr", "note")).toHaveAttribute("data-kind", "byRhythm");
    await expect(patient.rowPart("spo2", "note")).toHaveAttribute("data-kind", "notMeasurable");
    for (const key of ALL_ROWS) {
      await expectRowSpacing(patient, key, plainShape(key));
    }
  });

  test("MX-125 at 390 x 844 a panel that is not joined keeps the spacing with every control disabled", async ({
    page,
    session,
  }) => {
    const patient = await openDesk(page, session);
    await page.context().setOffline(true);
    await expect(page.getByText("Connection lost – reconnecting…")).toBeVisible();
    await expect(patient.valueButton("HR")).toBeDisabled();
    for (const key of ALL_ROWS) {
      await expectRowSpacing(patient, key, plainShape(key));
    }
  });

  test("MX-126 at 390 x 844 the rows and the pads card are 8 px apart and the pads card is 70 px high with 6 px 8 px of padding and 8 px between its parts", async ({
    page,
    session,
  }) => {
    await startAndAttach(session);
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    await new MonitorL15Page(devicePage).open(session.sessionCode);
    await expect.poll(() => session.instructor.deviceInstanceId()).toBeDefined();
    const patient = await showDesk(page, session, { size: PHONE });
    await expect(patient.padsCard()).toBeVisible();

    const rows = await patient.channelBoxes();
    expect(rows.map((row) => row.key)).toEqual(["hr", "spo2", "bp", "etco2", "rr", "temperature"]);
    for (const [index, row] of rows.entries()) {
      const before = rows[index - 1];
      if (before !== undefined) {
        near(row.y - bottom(before), 8, `${row.key}: the row above`);
      }
    }
    const pads = await boxOf(patient.padsCard());
    near(pads.y - bottom(lastOf(rows, "the last row")), 8, "the last row to the pads card");
    near(pads.height, 70, "the pads card");

    const [switchPart, texts] = await boxesOf(patient.padsCard().locator("xpath=./*"));
    if (switchPart === undefined || texts === undefined) {
      throw new Error("The pads card has a switch and a row of texts");
    }
    near(switchPart.y - pads.y, 7, "the switch from the top edge");
    near(switchPart.x - pads.x, 9, "the switch from the left edge");
    near(switchPart.width, SENSOR_WIDTH, "the switch column");
    near(switchPart.height, SENSOR_HEIGHT, "the switch card");
    near(texts.x - right(switchPart), 8, "the switch to the texts");
    const icon = await boxOf(patient.advancedIcon("pads"));
    near(right(pads) - right(icon), 9, "the sliders icon from the right edge");
    await devicePage.close();
  });

  test("MX-127 at 390 x 844 the fader box of a row with one line is the row width less 114 px, 16 px wider than the reference, and the targets keep their size", async ({
    page,
    session,
  }) => {
    const patient = await openDesk(page, session);
    const row = await boxOf(patient.deskRow("hr"));
    near(row.width, REFERENCE_ROW_WIDTH_PHONE, "the row is as wide as the reference");
    for (const key of ["hr", "spo2", "etco2", "rr", "temperature"] as const) {
      const fader = await boxOf(patient.faderBoxes(key));
      const rowBox = await boxOf(patient.deskRow(key));
      near(fader.width, rowBox.width - FADER_BOX_TAKES, `${key}: the fader box`);
    }
    near(
      (await boxOf(patient.faderBoxes("hr"))).width,
      REFERENCE_FADER_BOX_WIDTH_PHONE + 16,
      "HR: 16 px wider than the reference",
    );
    await expectTargets(patient);
  });

  test("MX-127 at 320 x 700 in Ukrainian every slider is at least 80 px wide, every target 44 px, the cards 88 x 56, the icon target stays in the row and nothing scrolls sideways", async ({
    page,
    session,
  }) => {
    const patient = await openDesk(page, session, { size: NARROW, language: "uk" });
    for (const slider of await patient.vitalsCard().getByRole("slider").all()) {
      expect((await boxOf(slider)).width).toBeGreaterThanOrEqual(79.5);
    }
    await expectTargets(patient);
    for (const [key, target] of [
      ["hr", "ecg"],
      ["bp", "nibp"],
    ] as const) {
      const row = await boxOf(patient.deskRow(key));
      const area = await patient.advancedTarget(target);
      expect(area.width, `${key}: the icon target is wide enough`).toBeGreaterThanOrEqual(
        TARGET - TOLERANCE,
      );
      expect(area.height, `${key}: the icon target is high enough`).toBeGreaterThanOrEqual(
        TARGET - TOLERANCE,
      );
      expect(area.x, `${key}: the icon target inside the row, left`).toBeGreaterThanOrEqual(row.x);
      expect(area.y, `${key}: the icon target inside the row, top`).toBeGreaterThanOrEqual(row.y);
      expect(area.x + area.width, `${key}: right`).toBeLessThanOrEqual(right(row) + TOLERANCE);
      expect(area.y + area.height, `${key}: bottom`).toBeLessThanOrEqual(bottom(row));
      const icon = await boxOf(patient.advancedIcon(target));
      near(icon.width, 32, `${key}: the icon is 32 px wide`);
      near(icon.height, 28, `${key}: the icon is 28 px high`);
    }
    const sideScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(sideScroll).toBe(false);
  });

  test("MX-122 MX-127 at 320 x 700 in Ukrainian a note of two lines makes the head higher than the sensor card: the gaps are measured from the note and the icon target stays in the row", async ({
    page,
    session,
  }) => {
    const patient = await openDesk(page, session, { size: NARROW, language: "uk" });
    const row = await boxOf(patient.deskRow("bp"));
    const sensor = await boxOf(patient.rowPart("bp", "sensor"));
    const nameRow = await boxOf(patient.rowPart("bp", "nameRow"));
    const note = await boxOf(patient.rowPart("bp", "note"));
    expect(note.height, "NIBP: the note has two lines").toBeGreaterThan(26);
    expect(
      bottom(note) - sensor.y,
      "NIBP: the head is higher than the sensor card",
    ).toBeGreaterThan(SENSOR_HEIGHT + 0.1);
    near(
      nameRow.y - row.y,
      HAIRLINE + PADDING_BLOCK,
      "NIBP: the name row at the top of the content",
    );
    await expectCardPadding(patient, "bp");
    await expectVerticalGaps(patient, "bp");
    const first = firstOf(await boxesOf(patient.rowLines("bp")), "NIBP: the first line");
    near(first.y - bottom(note), GAP_BLOCK, "NIBP: the first line 4 px under the note");
    const area = await patient.advancedTarget("nibp");
    expect(area.y, "NIBP: the icon target inside the row, top").toBeGreaterThanOrEqual(row.y);
    expect(
      area.y + area.height,
      "NIBP: the icon target ends above the first line",
    ).toBeLessThanOrEqual(first.y);
    near(area.height, TARGET, "NIBP: the icon target is 44 px high");
  });

  test("MX-128 at 1180 x 820 the channel is a column card with the padding and the gap of MX-116", async ({
    page,
    session,
  }) => {
    const patient = await openDesk(page, session, { size: COLUMN_COMPACT });
    const channel = await boxOf(patient.deskRow("hr"));
    const sensor = await boxOf(patient.rowPart("hr", "sensor"));
    const nameRow = await boxOf(patient.rowPart("hr", "nameRow"));
    near(sensor.x - channel.x, 7, "the sensor card from the left edge");
    near(sensor.y - channel.y, 9, "the sensor card from the top edge");
    near(nameRow.y - bottom(sensor), 6, "the sensor card to the name row");
    near(nameRow.x, sensor.x, "a column: the name row under the sensor card");
    await expect(patient.deskRow("hr")).toHaveCSS("padding-top", "8px");
    await expect(patient.deskRow("hr")).toHaveCSS("row-gap", "6px");
    await expect(patient.deskRow("hr")).toHaveCSS("padding-left", "6px");
  });

  test("MX-128 at 700 x 900 the channel is a column card too, with the padding and the gap of the column card", async ({
    page,
    session,
  }) => {
    const patient = await openDesk(page, session, { size: COLUMN_NARROW });
    const channel = await boxOf(patient.deskRow("hr"));
    const sensor = await boxOf(patient.rowPart("hr", "sensor"));
    const nameRow = await boxOf(patient.rowPart("hr", "nameRow"));
    // A channel of 83 px gives back its 6 px of side padding (MX-116): the card stands at the
    // hairline.
    near(sensor.x - channel.x, HAIRLINE, "the sensor card from the left edge");
    near(sensor.y - channel.y, 9, "the sensor card from the top edge");
    near(nameRow.y - bottom(sensor), 6, "the sensor card to the name row");
    await expect(patient.deskRow("hr")).toHaveCSS("padding-top", "8px");
    await expect(patient.deskRow("hr")).toHaveCSS("row-gap", "6px");
  });
});

/** MX-127: every −, +, value button and "Force value" is at least 44 px wide and high; the cards are 88 x 56. */
async function expectTargets(patient: PatientTabPage): Promise<void> {
  for (const key of ALL_ROWS) {
    const row = patient.deskRow(key);
    const targets = [
      patient.rowPart(key, "value"),
      patient.decreaseButtons(key),
      patient.increaseButtons(key),
      patient.forceButton(row),
    ];
    for (const target of targets) {
      for (const box of await boxesOf(target)) {
        expect(box.width, `${key}: a target is 44 px wide`).toBeGreaterThanOrEqual(
          TARGET - TOLERANCE,
        );
        expect(box.height, `${key}: a target is 44 px high`).toBeGreaterThanOrEqual(
          TARGET - TOLERANCE,
        );
      }
    }
    const sensor = await boxOf(patient.rowPart(key, "sensor"));
    near(sensor.width, SENSOR_WIDTH, `${key}: the sensor card is 88 px wide`);
    near(sensor.height, SENSOR_HEIGHT, `${key}: the sensor card is 56 px high`);
  }
}
