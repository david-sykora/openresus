import { z } from "zod";

import {
  CustomSetupProfileSummarySchema,
  RhythmIdSchema,
  SetupProfileDetailResponseSchema,
} from "@openresus/protocol";
import type { SetupProfileId } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { MonitorB8Page } from "../pages/monitor-b8.page.js";
import { MonitorC3Page } from "../pages/monitor-c3.page.js";
import {
  LANDSCAPE_VIEWPORT,
  MonitorG1Page,
  setPart,
  startMonitorG1Session,
} from "../pages/monitor-g1.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { UkrainianPage } from "../pages/ukrainian.page.js";
import { InstructorConnection, PATIENT_TICK_MS } from "../support/instructor-connection.js";
import { advanceTogether, startSession } from "../support/monitor-b8-steps.js";
import { CAPTURE_AFTER_ON_MS } from "../support/monitor-b8-visual.js";
import {
  RELEARNED_CAPTURE_MS,
  RUNTIME_AT_RELEARNED,
  openMonitored,
} from "../support/monitor-d3-visual.js";
import {
  HIDE_DEVICE_MENU_STYLE,
  expectScreenshot,
  requireVisualContainer,
} from "./visual-support.js";

import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

/** The device prefix of the baseline files of MonitorC3, MonitorB8 and MonitorD3. */
const PREFIX_C3 = "monitor-c3";
const PREFIX_B8 = "monitor-b8";
const PREFIX_D3 = "monitor-d3";

/** Time the `Lead` menu needs to open after the button press (L15-ECG-002). */
const MENU_OPEN_MS = 110;

/** Detents of the jog dial from `Alarms` to `Signals` in the main menu (C3-OPT-029). */
const SIGNALS_DETENTS = 1;

/** A setup profile, read as far as its language group: `general` (MonitorL15 and MonitorB8) or `system` (MonitorC3). */
const ProfileSchema = z.looseObject({
  general: z.looseObject({ language: z.string() }).optional(),
  system: z.looseObject({ language: z.string() }).optional(),
});

test.beforeEach(requireVisualContainer);

/** The session a profile is made in: its ids, token and the connected instructor. */
interface ProfileSession {
  readonly sessionId: string;
  readonly sessionCode: string;
  readonly instructorToken: string;
  readonly instructor: InstructorConnection;
}

/** A session that allows MonitorC3 only, with the instructor connected. */
async function c3Session(page: Page, serverControl: ServerControl): Promise<ProfileSession> {
  const created = await serverControl.createSession(["monitor-c3"]);
  const instructor = await InstructorConnection.join(created, serverControl);
  page.once("close", () => {
    instructor.close();
  });
  return {
    sessionId: created.sessionId,
    sessionCode: created.sessionCode,
    instructorToken: created.instructorToken,
    instructor,
  };
}

/**
 * Creates a custom setup profile of `deviceId` on the base `baseProfileId` with the language
 * Ukrainian, as the control panel would, and makes it the default of the model, so the device
 * joins with it and takes its language. The device page of these tests joins with the
 * profile as its first profile, so its screen texts are Ukrainian from the start.
 */
async function ukrainianProfile(
  page: Page,
  session: ProfileSession,
  deviceId: "monitor-l15" | "monitor-c3" | "monitor-b8",
  baseProfileId: string,
): Promise<SetupProfileId> {
  await page.goto("/");
  const base = `/api/sessions/${session.sessionId}/setup-profiles`;
  const headers = {
    authorization: `Bearer ${session.instructorToken}`,
    "content-type": "application/json",
  };
  const detail = SetupProfileDetailResponseSchema.parse(
    await page.evaluate(
      async ({ url, requestHeaders }): Promise<unknown> =>
        (await fetch(url, { headers: requestHeaders })).json(),
      { url: `${base}/${baseProfileId}?deviceId=${deviceId}`, requestHeaders: headers },
    ),
  );
  const parsed = ProfileSchema.parse(detail.profile);
  const profile =
    deviceId === "monitor-c3"
      ? { ...parsed, system: { ...parsed.system, language: "uk" } }
      : { ...parsed, general: { ...parsed.general, language: "uk" } };
  const created = CustomSetupProfileSummarySchema.parse(
    await page.evaluate(
      async ({ url, requestHeaders, data }): Promise<unknown> =>
        (
          await fetch(url, { method: "POST", headers: requestHeaders, body: JSON.stringify(data) })
        ).json(),
      {
        url: base,
        requestHeaders: headers,
        data: { deviceId, name: "Українська", baseProfileId, profile },
      },
    ),
  );
  await session.instructor.command({
    type: "setDefaultSetupProfile",
    deviceId,
    profileId: created.id,
  });
  return created.id;
}

test.describe("MonitorL15 in Ukrainian at a frozen session time", () => {
  test("L15-MSG-004 the home screen in Ukrainian", async ({ page, session }) => {
    await ukrainianProfile(page, session, "monitor-l15", "als-training");
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await expect(device.screen()).toBeVisible();
    await expectScreenshot(page, "uk-home");
  });

  test("L15-MSG-004 the Lead menu in Ukrainian", async ({ page, session }) => {
    await ukrainianProfile(page, session, "monitor-l15", "als-training");
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await device.pressNamed("LEAD (відведення)");
    await device.advance(MENU_OPEN_MS);
    await expect(device.listMenu()).toBeVisible();
    await expectScreenshot(page, "uk-lead-menu");
  });

  test("L15-MSG-004 the Push ANALYZE panel in Ukrainian", async ({ page, session }) => {
    await session.instructor.command({
      type: "setRhythm",
      rhythmId: RhythmIdSchema.parse("vf"),
    });
    await session.instructor.command({ type: "setAttachment", attachment: "pads", value: true });
    await ukrainianProfile(page, session, "monitor-l15", "aed-training");
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await expect(device.menuPanel()).toBeVisible();
    await expectScreenshot(page, "uk-aed-push-analyze-panel");
  });
});

test.describe("MonitorC3 in Ukrainian at a frozen session time", () => {
  test("C3-MSG-014 the home screen in Ukrainian", async ({ page, serverControl }) => {
    const session = await c3Session(page, serverControl);
    await ukrainianProfile(page, session, "monitor-c3", "als-training");
    const device = new MonitorC3Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await device.releaseFocus();
    await device.advanceToQuietFrame();
    await expectScreenshot(page, "uk-home", PREFIX_C3);
  });

  test("C3-MSG-014 the AED panel in Ukrainian", async ({ page, serverControl }) => {
    const session = await c3Session(page, serverControl);
    await ukrainianProfile(page, session, "monitor-c3", "aed-training");
    const device = new MonitorC3Page(page);
    await device.open(session.sessionCode);
    await device.bootInAed();
    await device.releaseFocus();
    await device.advanceToQuietFrame();
    await expectScreenshot(page, "uk-aed", PREFIX_C3);
  });

  test("C3-MSG-014 the main menu in Ukrainian", async ({ page, serverControl }) => {
    const session = await c3Session(page, serverControl);
    await ukrainianProfile(page, session, "monitor-c3", "als-training");
    const device = new MonitorC3Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await device.releaseFocus();
    await device.advanceToQuietFrame();
    await device.pressDialNamed("Поворотний регулятор");
    for (let step = 0; step < SIGNALS_DETENTS; step += 1) {
      await page.keyboard.press("ArrowDown");
    }
    await device.pressDialNamed("Поворотний регулятор");
    await expect(device.mainMenu()).toBeVisible();
    await device.releaseFocus();
    await expectScreenshot(page, "uk-main-menu", PREFIX_C3);
  });
});

test.describe("MonitorB8 in Ukrainian at a frozen session time", () => {
  test("B8-SET-010 the normal screen in Ukrainian", async ({ page, serverControl }) => {
    const started = await startSession(page, serverControl, true);
    // The removed model command moved the patient clock by one tick before the device joined; the baselines were taken with that tick.
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await ukrainianProfile(
      page,
      {
        sessionId: started.created.sessionId,
        sessionCode: started.created.sessionCode,
        instructorToken: started.created.instructorToken,
        instructor: started.instructor,
      },
      "monitor-b8",
      "als-training",
    );
    const device = new MonitorB8Page(page);
    await device.open(started.created.sessionCode);
    await device.pressPower();
    await expect(device.screen()).toHaveAttribute("data-power-state", "on");
    await advanceTogether(device, serverControl, CAPTURE_AFTER_ON_MS);
    await device.unlockAudio();
    await expectScreenshot(page, "uk-main-screen", PREFIX_B8);
  });
});

test.describe("MonitorD3 in Ukrainian at a frozen session time", () => {
  test("D3-SET-007 D3-SET-010 monitor-d3-uk-main-screen baseline: Monitor mode in Ukrainian after the relearn, the profile language uk: the soft keys, the prompt area and the labels in Ukrainian", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openMonitored(
      page,
      serverControl,
      { general: { language: "uk" } },
      "Monitor",
      RELEARNED_CAPTURE_MS,
      { pads: true },
    );
    await expect(device.runtime()).toHaveText(RUNTIME_AT_RELEARNED);
    await expect(device.prompt()).toHaveText("Запуск CO2");
    await expect(device.part("block-ecgBlock").getByTestId("heart")).toHaveCount(0);
    await device.unlockAudio();
    await expectScreenshot(page, "uk-main-screen", PREFIX_D3);
  });
});

test.describe("MonitorG1 in Ukrainian", () => {
  test("DM-15 OQ-2601 G1-SET-001 monitor-g1-uk-main-screen baseline at 1280 x 720: the screen of a MonitorG1 in the Ukrainian of the visitor's UI, pads and cuff attached", async ({
    page,
    serverControl,
  }) => {
    await new UkrainianPage(page).useUkrainian();
    const session = await startMonitorG1Session(page, serverControl, false);
    for (const part of ["pads", "nibpCuff", "spo2Probe", "co2Line"] as const) {
      await setPart(session.instructor, part, true);
    }
    const device = new MonitorG1Page(page);
    await device.open(session.created.sessionCode, LANDSCAPE_VIEWPORT);
    await expect(device.region("ecg.number")).toHaveText("80", { timeout: 20_000 });
    await expect(device.region("co2.number")).toHaveText("38");
    await expect(device.region("defi.status")).toHaveText("Готово");
    await device.dismissSoundHint();
    await expect(page).toHaveScreenshot("monitor-g1-uk-main-screen-1280x720.png", {
      animations: "disabled",
      maxDiffPixelRatio: 0.001,
      stylePath: HIDE_DEVICE_MENU_STYLE,
    });
  });
});
