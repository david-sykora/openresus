import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DevicePickerPage } from "../pages/device-picker.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import {
  LANDSCAPE_VIEWPORT,
  MonitorG1Page,
  PORTRAIT_SCALE_ONE_VIEWPORT,
  setPart,
  startMonitorG1Session,
} from "../pages/monitor-g1.page.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";
import { startSession } from "../support/monitor-b8-steps.js";

import type { G1Box, G1Viewport } from "../pages/monitor-g1.page.js";

const REPOSITORY_ROOT = join(import.meta.dirname, "..", "..");

/** How long a device join and the first snapshot may take. */
const JOIN_TIMEOUT_MS = 20_000;

/** The layout tables of the specification by table letter (`L` landscape, `P` portrait): the contract of the layout (G1-STG-010). */
function layoutTables(): ReadonlyMap<string, ReadonlyMap<string, G1Box>> {
  const text = readFileSync(
    join(REPOSITORY_ROOT, "docs", "devices", "monitor-g1", "01-stage-and-layout.md"),
    "utf8",
  );
  const tables = new Map<string, Map<string, G1Box>>();
  let current: Map<string, G1Box> | undefined;
  for (const line of text.split("\n")) {
    const heading = /^Table ([LP])\d, /u.exec(line);
    if (heading?.[1] !== undefined) {
      current = tables.get(heading[1]) ?? new Map<string, G1Box>();
      tables.set(heading[1], current);
    } else if (line.startsWith("## ")) {
      current = undefined;
    }
    const row =
      /^\|\s*`([A-Za-z0-9.]+)`\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|/u.exec(
        line,
      );
    if (current !== undefined && row !== null) {
      current.set(String(row[1]), {
        x: Number(row[2]),
        y: Number(row[3]),
        width: Number(row[4]),
        height: Number(row[5]),
      });
    }
  }
  return tables;
}

/** The regions that are no element of the screen: the two columns only hold layout, and the charge bar is a child of `Charge` (G1-SCR-019). */
const NOT_ELEMENTS: ReadonlySet<string> = new Set([
  "vitalsColumn",
  "controlsColumn",
  "defi.chargeBar",
]);

const STAGES: readonly (readonly [string, G1Viewport, string])[] = [
  ["landscape", LANDSCAPE_VIEWPORT, "L"],
  ["portrait", PORTRAIT_SCALE_ONE_VIEWPORT, "P"],
];

/** The 13 buttons of the screen in the order of the screen with their names in English (G1-SCR-041). */
const BUTTON_NAMES = [
  "Pads",
  "II",
  "Measure BP",
  "SYNC off",
  "Decrease energy",
  "Increase energy",
  "Charge",
  "SHOCK",
  "Decrease rate",
  "Increase rate",
  "Decrease current",
  "Increase current",
  "Start pacing",
] as const;

/** A device page of a new session of MonitorG1 and the connection of the instructor. */
interface OpenedG1 {
  readonly device: MonitorG1Page;
  readonly session: Awaited<ReturnType<typeof startMonitorG1Session>>;
}

/** Opens the device page of a new session of MonitorG1 at a viewport; the instructor is connected. */
async function openDevice(
  page: Parameters<typeof startMonitorG1Session>[0],
  serverControl: Parameters<typeof startMonitorG1Session>[1],
  viewport: G1Viewport,
  run = false,
): Promise<OpenedG1> {
  const session = await startMonitorG1Session(page, serverControl, run);
  const device = new MonitorG1Page(page);
  await device.open(session.created.sessionCode, viewport);
  return { device, session };
}

test.describe("MonitorG1 shell: join, static screen, both orientations", () => {
  test("G1-PWR-001 G1-PWR-002 G1-PLT-015 G1-PLT-061 the picker lists MonitorG1 and a click opens the static screen at once: one powerChanged on in the run record, the monitor-g1 connected", async ({
    page,
    serverControl,
  }) => {
    const session = await startMonitorG1Session(page, serverControl, true);
    await pinDeviceClient(page);
    await page.setViewportSize(LANDSCAPE_VIEWPORT);
    const picker = new DevicePickerPage(page);
    await picker.freezeClock();
    await picker.open(session.created.sessionCode);
    await expect(picker.rows()).toHaveCount(1);
    await picker.link("MonitorG1").click();
    await page.waitForURL(`**/d/${session.created.sessionCode}/monitor-g1`);
    const device = new MonitorG1Page(page);
    await device.waitUntilDrawn();
    await expect(device.root()).toHaveAttribute("data-orientation", "landscape");
    await expect(device.button("Pads")).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(() => session.instructor.joinedDevices().map((joined) => joined.deviceId), {
        timeout: JOIN_TIMEOUT_MS,
      })
      .toEqual(["monitor-g1"]);
    const powerChanges = (): readonly boolean[] =>
      session.instructor.eventsOfType("powerChanged").map((entry) => entry.payload.on);
    await expect.poll(powerChanges, { timeout: JOIN_TIMEOUT_MS }).toEqual([true]);
    await serverControl.advanceClock(4 * PATIENT_TICK_MS);
    expect(powerChanges()).toEqual([true]);
  });

  test("G1-PLT-061 the add-monitor sheet of the panel Monitor offers MonitorG1 as the fifth card, a monitor / defibrillator, and its link opens /d/<code>/monitor-g1", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl, true);
    await page.setViewportSize({ width: 1180, height: 820 });
    await new ControlPanelPage(page).open(
      started.created.sessionId,
      started.created.instructorToken,
    );
    // The page clock of a device page is the clock of the whole context: the panel must be live before a device opens.
    await expect(new ControlPanelPage(page).content()).toBeVisible();
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await devices.addMonitor().click();
    const cards = devices.sheet().getByRole("radio");
    await expect(cards).toHaveCount(5);
    await expect(cards.last()).toContainText("MonitorG1");
    await expect(cards.last()).toContainText("monitor / defibrillator");
    await devices.modelCard("MonitorG1").click();
    await expect(devices.modelCard("MonitorG1")).toHaveAttribute("aria-checked", "true");
    await expect(devices.openHere()).toHaveAttribute("href", /\/d\/[A-Z0-9]{6}\/monitor-g1$/u);
  });

  for (const [name, viewport, letter] of STAGES) {
    test(`G1-STG-003 G1-STG-010 G1-STG-020 G1-STG-021 G1-STG-022 G1-STG-023 G1-STG-024 G1-STG-025 G1-STG-026 G1-STG-030 G1-STG-031 G1-STG-032 G1-STG-033 G1-STG-034 G1-STG-035 G1-STG-036 in the ${name} stage every region of the screen stands at the rectangle of its table in the browser`, async ({
      page,
      serverControl,
    }) => {
      const { device } = await openDevice(page, serverControl, viewport);
      await expect(device.root()).toHaveAttribute("data-orientation", name);
      const table = layoutTables().get(letter);
      expect(table?.size).toBe(56);
      const expectedNames = [...(table?.keys() ?? [])].filter(
        (region) => !NOT_ELEMENTS.has(region),
      );
      expect([...(await device.regionNames())].sort()).toEqual(expectedNames.sort());
      for (const [region, expected] of table ?? []) {
        if (!NOT_ELEMENTS.has(region)) {
          expect(await device.boxOf(region), `${name} ${region}`).toEqual(expected);
        }
      }
    });
  }

  test("G1-STG-004 G1-STG-030 a resize across the square switches the layout at once without a reload, and the portrait screen needs no scrolling", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT);
    const root = await device.root().elementHandle();
    await device.resize(PORTRAIT_SCALE_ONE_VIEWPORT);
    await expect(device.root()).toHaveAttribute("data-orientation", "portrait");
    expect(await root.evaluate((element) => element.isConnected)).toBe(true);
    const portrait = layoutTables().get("P");
    expect(await device.boxOf("pace.button")).toEqual(portrait?.get("pace.button"));
    const sizes = await device.scrollSizes();
    expect(sizes.document.height).toBeLessThanOrEqual(sizes.viewport.height);
    expect(sizes.document.width).toBeLessThanOrEqual(sizes.viewport.width);
    const last = await device.boxOf("pace.block");
    // The window is the 844 px stage plus the 68 px bar of the menu button (DM-24): the block ends 8 px above the stage's bottom edge.
    expect(last.y + last.height).toBeLessThanOrEqual(PORTRAIT_SCALE_ONE_VIEWPORT.height - 68 - 8);
    await device.resize(LANDSCAPE_VIEWPORT);
    await expect(device.root()).toHaveAttribute("data-orientation", "landscape");
    expect(await device.boxOf("pace.button")).toEqual(layoutTables().get("L")?.get("pace.button"));
  });

  for (const [name, viewport] of STAGES) {
    test(`G1-STG-012 G1-STG-016 in the ${name} stage every touch target is at least 44 x 44 px and no text is cut: the text of no region is wider than its box`, async ({
      page,
      serverControl,
    }) => {
      const { device } = await openDevice(page, serverControl, viewport);
      for (const buttonName of BUTTON_NAMES) {
        const box = await device.button(buttonName).boundingBox();
        expect(box?.width, `${buttonName} width`).toBeGreaterThanOrEqual(44);
        expect(box?.height, `${buttonName} height`).toBeGreaterThanOrEqual(44);
      }
      const overflowing: string[] = [];
      for (const region of await device.regionNames()) {
        if (await device.overflowsHorizontally(region)) {
          overflowing.push(region);
        }
      }
      expect(overflowing).toEqual([]);
    });
  }

  test("G1-PWR-004 G1-PLT-002 G1-SCR-036 the values are those of the patient and the sources of the pads and the cuff decide the status lines and Charge, Start pacing and Measure BP", async ({
    page,
    serverControl,
  }) => {
    const { device, session } = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT);
    // Nothing is attached: every source is missing, so every number is the en dash (G1-PLT-002).
    await expect(device.region("ecg.number")).toHaveText("–");
    await expect(device.region("spo2.number")).toHaveText("–");
    await expect(device.region("co2.number")).toHaveText("–");
    await setPart(session.instructor, "spo2Probe", true);
    await setPart(session.instructor, "co2Line", true);
    await setPart(session.instructor, "pads", true);
    await expect(device.region("ecg.number")).toHaveText("80", { timeout: JOIN_TIMEOUT_MS });
    await expect(device.region("spo2.number")).toHaveText("98");
    await expect(device.region("co2.number")).toHaveText("38");
    await expect(device.region("spo2.pulse")).toHaveText("PR 80 /min");
    await expect(device.region("co2.resp")).toHaveText("RR 16 /min");
    await setPart(session.instructor, "pads", false);
    await expect(device.region("ecg.number")).toHaveText("–");
    await expect(device.region("defi.status")).toHaveText("Attach the pads");
    await expect(device.region("nibp.number")).toHaveText("–/–");
    await expect(device.region("nibp.mean")).toHaveText("");
    await expect(device.region("nibp.status")).toHaveText("Attach the cuff");
    await expect(device.region("pace.state")).toHaveText("Attach the pads");
    await expect(device.button("Charge")).toBeDisabled();
    await expect(device.button("Start pacing")).toBeDisabled();
    await expect(device.button("Measure BP")).toBeDisabled();
    await expect(device.button("SHOCK")).toBeDisabled();
    await session.instructor.command({ type: "setAttachment", attachment: "pads", value: true });
    await session.instructor.command({
      type: "setAttachment",
      attachment: "nibpCuff",
      value: true,
    });
    await expect(device.region("defi.status")).toHaveText("Ready");
    await expect(device.region("nibp.status")).toHaveText("Measured on demand only");
    await expect(device.button("Charge")).toBeEnabled();
    await expect(device.button("Start pacing")).toBeEnabled();
    await expect(device.button("Measure BP")).toBeEnabled();
    await expect(device.button("SHOCK")).toBeDisabled();
    await expect(device.region("defi.energyValue")).toHaveText("200 J");
    await expect(device.region("pace.state")).toHaveText("Off");
    await expect(device.region("pace.rateValue")).toHaveText("70");
    await expect(device.region("pace.curValue")).toHaveText("60");
    await expect(device.button("SYNC off")).toHaveAttribute("aria-pressed", "false");
    await session.instructor.command({ type: "setAttachment", attachment: "pads", value: false });
    await expect(device.region("defi.status")).toHaveText("Attach the pads");
    await expect(device.button("Charge")).toBeDisabled();
  });

  test("G1-SCR-016 G1-SCR-040 G1-SCR-041 the keyboard goes through the controls in the order of the screen, a disabled button is skipped and the focus ring is 3 px in the focus colour with an offset of 2 px", async ({
    page,
    serverControl,
  }) => {
    const { device, session } = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT);
    await session.instructor.command({ type: "setAttachment", attachment: "pads", value: true });
    await session.instructor.command({
      type: "setAttachment",
      attachment: "nibpCuff",
      value: true,
    });
    await expect(device.button("Charge")).toBeEnabled({ timeout: JOIN_TIMEOUT_MS });
    const visited: string[] = [];
    for (let count = 0; count < BUTTON_NAMES.length - 1; count += 1) {
      await page.keyboard.press("Tab");
      visited.push(await device.focusedName());
    }
    // `SHOCK` is disabled while no charge is held, so the keyboard skips it (G1-SCR-041).
    expect(visited).toEqual(BUTTON_NAMES.filter((name) => name !== "SHOCK"));
    expect(await device.focusRing()).toEqual({
      width: "3px",
      colour: "rgb(59, 130, 246)",
      offset: "2px",
    });
    await expect(device.root().getByRole("region", { name: "Defibrillation" })).toBeVisible();
    await expect(device.root().getByRole("region", { name: "Pacing" })).toBeVisible();
    await expect(device.root().getByRole("group", { name: "ECG lead" })).toBeVisible();
    await expect(device.root().getByRole("heading", { level: 1 })).toHaveText(
      "Monitor-defibrillator",
    );
  });

  test("OQ-2603 the host shows its sound hint over the silent MonitorG1 until the first click, and a click hides it", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT);
    await expect(page.getByRole("status")).toHaveText("Click anywhere to enable sound");
    await device.dismissSoundHint();
    await expect(page.getByRole("status")).toHaveCount(0);
  });

  test("G1-SCR-010 UI-06 the screen stands in the two bundled faces and fetches nothing from another origin", async ({
    page,
    serverControl,
  }) => {
    const foreign: string[] = [];
    page.on("request", (request) => {
      const { protocol, origin } = new URL(request.url());
      if (protocol.startsWith("http") && origin !== "http://127.0.0.1:4173") {
        foreign.push(request.url());
      }
    });
    const { device, session } = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT);
    await setPart(session.instructor, "pads", true);
    await expect(device.region("ecg.number")).toHaveText("80", { timeout: JOIN_TIMEOUT_MS });
    expect(await device.faceStates()).toEqual(["400:loaded", "700:loaded"]);
    expect(foreign).toEqual([]);
  });
});
