import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { ThemePage } from "../pages/theme.page.js";
import { expectNoAxeViolations } from "../support/axe.js";
import { PREVIEW_ORIGIN } from "../support/e2e-addresses.js";
import {
  PANEL_VIEWPORT,
  joinC3,
  openDevicesTab,
  openMonitorPanel,
  startSession,
} from "../support/monitor-c3-journey-steps.js";

import type { ThemeName } from "../pages/theme.page.js";
import type { StartedSession } from "../support/monitor-c3-journey-steps.js";
import type { Locator, Page } from "@playwright/test";

const PHONE = { width: 390, height: 844 } as const;
const WIDE = { width: 1920, height: 1080 } as const;
const THEMES: readonly ThemeName[] = ["light", "dark"];

/** A box in CSS px. */
interface PageBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The box of a visible locator on the page. */
async function boxOf(locator: Locator): Promise<PageBox> {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return box ?? { x: 0, y: 0, width: 0, height: 0 };
}

/** A MonitorL15 joins the session on a page of its own, and the server lists its instance. */
async function joinL15(page: Page, started: StartedSession): Promise<void> {
  const devicePage = await page.context().newPage();
  await pinDeviceClient(devicePage);
  await new MonitorL15Page(devicePage).open(started.created.sessionCode);
  await expect.poll(() => started.instructor.deviceInstanceId()).toBeDefined();
}

/** Expects `lower` to stand completely under `upper`: names over pills, a title over the button that wraps under it. */
async function expectBelow(lower: Locator, upper: Locator): Promise<void> {
  const under = await lower.boundingBox();
  const over = await upper.boundingBox();
  expect(under).not.toBeNull();
  expect(over).not.toBeNull();
  expect((under?.y ?? 0) >= (over?.y ?? 0) + (over?.height ?? 0)).toBe(true);
}

test.describe("the device list of the panel Monitor", () => {
  test("PV-03 PV-04 PV-05 a MonitorL15 and a MonitorC3 are both listed, Control switches every section and the cards name the device", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl);
    await joinL15(page, started);
    await joinC3(page, started);
    await page.setViewportSize(WIDE);
    await new ControlPanelPage(page).open(
      started.created.sessionId,
      started.created.instructorToken,
    );
    const devices = new DeviceTabPage(page);
    await devices.openPanel();

    await expect(devices.row(/^MonitorL15/u)).toBeVisible();
    await expect(devices.row(/^MonitorC3/u)).toBeVisible();
    await expect(devices.list()).toContainText(/2 monitors|2 monitory/u);
    await expect(devices.controlledRow()).toContainText("MonitorL15");
    const power = page.getByRole("region", { name: /^(Power|Napájení|Живлення)$/u });
    await expect(power).toContainText("MonitorL15");
    await expect(devices.battery1()).toBeVisible();

    await devices
      .row(/^MonitorC3/u)
      .getByRole("button", { name: /^(Control|Ovládat)/u })
      .click();
    await expect(devices.controlledRow()).toContainText("MonitorC3");
    await expect(power).toContainText("MonitorC3");
    await expect(devices.slotBattery("Patient module")).toBeVisible();
    await expect(devices.profileCard()).toContainText("MonitorC3");

    // The choice survives a reload of the panel.
    await page.reload();
    await devices.openPanel();
    await expect(devices.controlledRow()).toContainText("MonitorC3");
  });

  test("PV-07 a pending slot is made by the sheet, survives a reload, opens the sheet at the connection, is cancelled, and a joining device replaces it", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl);
    const devices = await openDevicesTab(page, started);
    await joinL15(page, started);
    await expect(devices.row(/^MonitorL15/u)).toBeVisible();

    await devices.addMonitor().click();
    await devices.modelCard("MonitorC3").click();
    await devices
      .sheet()
      .getByRole("button", { name: /^(Done|Hotovo)$/u })
      .click();
    await expect(devices.pendingSlot("MonitorC3")).toContainText(/0 min/u);

    await page.reload();
    await devices.openPanel();
    await expect(devices.pendingSlot("MonitorC3")).toBeVisible();

    await devices
      .pendingSlot("MonitorC3")
      .getByRole("button", { name: /^(Show the QR|Zobrazit QR)/u })
      .click();
    await expect(devices.modelCard("MonitorC3")).toHaveAttribute("aria-checked", "true");
    await expect(
      devices.sheet().getByRole("heading", { name: /^(Connection|Připojení)$/u }),
    ).toBeFocused();
    await devices
      .sheet()
      .getByRole("button", { name: /^(Done|Hotovo)$/u })
      .click();

    await devices
      .pendingSlot("MonitorC3")
      .getByRole("button", { name: /^(Cancel|Zrušit)/u })
      .click();
    await expect(devices.pendingSlot("MonitorC3")).toHaveCount(0);

    await devices.addMonitor().click();
    await devices.modelCard("MonitorC3").click();
    await devices
      .sheet()
      .getByRole("button", { name: /^(Done|Hotovo)$/u })
      .click();
    await expect(devices.pendingSlot("MonitorC3")).toBeVisible();
    await joinC3(page, started);
    await expect(devices.pendingSlot("MonitorC3")).toHaveCount(0);
    await expect(devices.row(/^MonitorC3/u)).toBeVisible();
  });

  test("PV-03 PV-04 on a phone the cards stack, the head row wraps and the document does not scroll", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl);
    await joinL15(page, started);
    await joinC3(page, started);
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).open(
      started.created.sessionId,
      started.created.instructorToken,
    );
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    const row = devices.row(/^MonitorL15/u);
    await expect(row).toBeVisible();
    await expectBelow(
      row.getByText(/Connected|Připojeno/u).first(),
      row.getByText("MonitorL15", { exact: true }).first(),
    );
    await expectBelow(devices.addMonitor(), devices.list().getByRole("heading", { level: 2 }));
    const scrolls = await page.evaluate(() => {
      const element = document.scrollingElement;
      return element === null
        ? true
        : element.scrollHeight !== window.innerHeight || element.scrollWidth !== window.innerWidth;
    });
    expect(scrolls).toBe(false);
  });

  for (const theme of THEMES) {
    test(`PV-03 PV-06 PV-09 the panel Monitor, the add-monitor sheet and the profile card have no WCAG violations in the ${theme} theme`, async ({
      browser,
      page,
      serverControl,
    }) => {
      const started = await startSession(page, serverControl);
      await joinL15(page, started);
      await joinC3(page, started);
      // The panel gets a context of its own, whose clock runs, so axe can use timers.
      const panelContext = await browser.newContext({ baseURL: PREVIEW_ORIGIN, locale: "en-US" });
      try {
        const panelPage = await panelContext.newPage();
        await new ThemePage(panelPage).useStored(theme);
        await panelPage.setViewportSize(PANEL_VIEWPORT);
        await new ControlPanelPage(panelPage).open(
          started.created.sessionId,
          started.created.instructorToken,
        );
        const devices = new DeviceTabPage(panelPage);
        await devices.openPanel();
        await expect(devices.row(/^MonitorC3/u)).toBeVisible();
        await expect(devices.profileCard()).toBeVisible();
        await expectNoAxeViolations(panelPage);
        await panelPage.setViewportSize(WIDE);
        await expectNoAxeViolations(panelPage);
        await devices.addMonitor().click();
        await expect(devices.sheet()).toBeVisible();
        await expectNoAxeViolations(panelPage);
      } finally {
        await panelContext.close();
      }
    });
  }
});

test.describe("the add-monitor dialog of the panel Monitor", () => {
  test("MX-75 PV-06 PV-07 the dialog stands over the panel, is centred from 700 px with the model, the profile and the connection, makes a slot, and closing it keeps the slot and the panel", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl);
    await joinL15(page, started);
    const devices = await openMonitorPanel(page, started);
    await expect(devices.row(/^MonitorL15/u)).toBeVisible();

    await devices.addMonitor().click();
    await expect(devices.sheet()).toBeVisible();
    await expect(devices.panel()).toBeVisible();
    // The content: the model cards, the profile, the connection with the QR, the link, the copy
    // buttons, "Open here" and the note.
    await expect(
      devices.sheet().getByRole("radiogroup", { name: /^(Model|Модель)$/u }),
    ).toBeVisible();
    await expect(devices.sheet().getByRole("combobox")).toBeVisible();
    await expect(devices.sheet().getByRole("img", { name: /Scan|Naskenujte/u })).toBeVisible();
    await expect(devices.openHere()).toHaveAttribute("href", /\/d\/[A-Z0-9]{6}\/monitor-l15$/u);
    await expect(
      devices.sheet().getByRole("button", { name: /^(Copy link|Kopírovat odkaz)$/u }),
    ).toBeVisible();
    await expect(
      devices.sheet().getByRole("button", { name: /^(Copy without sound|Kopírovat bez zvuku)$/u }),
    ).toBeVisible();
    // The adaptive dialog is centred from 700 px of the window, 700 px wide here.
    const box = await boxOf(devices.sheet());
    expect(box.x + box.width / 2).toBeCloseTo(PANEL_VIEWPORT.width / 2, -1);
    expect(box.width).toBeCloseTo(700, -1);

    await devices.modelCard("MonitorC3").click();
    await devices
      .sheet()
      .getByRole("button", { name: /^(Done|Hotovo)$/u })
      .click();
    await expect(devices.sheet()).toBeHidden();
    await expect(devices.panel()).toBeVisible();
    await expect(devices.pendingSlot("MonitorC3")).toBeVisible();
  });

  test("MX-75 on a phone the dialog comes up from the bottom edge over the panel that covers the window", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl);
    await joinL15(page, started);
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).open(
      started.created.sessionId,
      started.created.instructorToken,
    );
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    const panelBox = await boxOf(devices.panel());
    expect(panelBox.width).toBeCloseTo(PHONE.width, 0);
    expect(panelBox.height).toBeCloseTo(PHONE.height, 0);
    await devices.addMonitor().click();
    const box = await boxOf(devices.sheet());
    expect(box.width).toBeCloseTo(PHONE.width, 0);
    expect(box.y + box.height).toBeCloseTo(PHONE.height, 0);
    expect(box.y).toBeGreaterThan(0);
  });

  for (const theme of THEMES) {
    test(`MX-74 MX-75 the panel Monitor and its add-monitor dialog have no WCAG violations in the ${theme} theme`, async ({
      browser,
      page,
      serverControl,
    }) => {
      const started = await startSession(page, serverControl);
      await joinL15(page, started);
      await joinC3(page, started);
      const panelContext = await browser.newContext({ baseURL: PREVIEW_ORIGIN, locale: "en-US" });
      try {
        const panelPage = await panelContext.newPage();
        await new ThemePage(panelPage).useStored(theme);
        await panelPage.setViewportSize(PANEL_VIEWPORT);
        await new ControlPanelPage(panelPage).open(
          started.created.sessionId,
          started.created.instructorToken,
        );
        const devices = new DeviceTabPage(panelPage);
        await devices.openPanel();
        await expect(devices.row(/^MonitorC3/u)).toBeVisible();
        await expect(devices.profileCard()).toBeVisible();
        await expectNoAxeViolations(panelPage);
        await devices.addMonitor().click();
        await expect(devices.sheet()).toBeVisible();
        await expectNoAxeViolations(panelPage);
      } finally {
        await panelContext.close();
      }
    });
  }
});
