import { pinDeviceClient } from "./control-panel.page.js";

import type { Locator, Page } from "@playwright/test";

/** A box in CSS px. */
export interface MenuPageBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The size of a viewport in CSS px. */
export interface MenuViewport {
  readonly width: number;
  readonly height: number;
}

/** The selector of what a participant can press or focus inside a device stage: hotspots, buttons, links and fields. */
const STAGE_CONTROLS =
  'button, a[href], input, select, textarea, [role="button"], [role="slider"], [role="switch"], [tabindex]';

/**
 * Page object of the menu of a device page `/d/<CODE>/<model>` and of the page "Disconnected from
 * the training" (DM-01..DM-11). The names are the English texts of the catalogue.
 */
export class DeviceMenuPage {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /**
   * Opens a device page at a viewport with the client id pinned (so a second join is the same
   * device) and waits for the menu button. `query` is added to the address, for example `?sound=off`.
   */
  public async open(
    code: string,
    deviceId: string,
    viewport: MenuViewport,
    query = "",
  ): Promise<void> {
    await this.page.setViewportSize(viewport);
    await pinDeviceClient(this.page);
    await this.page.goto(`/d/${code}/${deviceId}${query}`);
    await this.button().waitFor();
  }

  /** The round menu button (DM-01). The test id, not the name, because a device may have a control named Menu. */
  public button(): Locator {
    return this.page.getByTestId("device-menu-button");
  }

  /** The open menu. */
  public dialog(): Locator {
    return this.page.getByRole("dialog");
  }

  /** The switch of the sound (DM-06). */
  public soundSwitch(): Locator {
    return this.dialog().getByRole("switch", { name: "Sound", exact: true });
  }

  /** A row or button of the open menu by its name. */
  public action(name: string): Locator {
    return this.dialog().getByRole("button", { name, exact: true });
  }

  /** The line `<device name> · Training <code>` of the open menu or of the left page (DM-04). */
  public trainingLine(): Locator {
    return this.page.locator("p").filter({ hasText: /· Training [A-Z0-9]{6}$/u });
  }

  /** The text at the top right while the sound is off (DM-07). */
  public soundOffText(): Locator {
    return this.page.getByText("Sound off", { exact: true });
  }

  /** The heading of a confirmation (DM-09, DM-10). */
  public confirmation(): Locator {
    return this.dialog().getByRole("heading", { level: 3 });
  }

  /** The heading of the page "Disconnected from the training" (DM-11). */
  public leftHeading(): Locator {
    return this.page.getByRole("heading", { level: 1, name: "Disconnected from the training" });
  }

  /** The ink button of the left page (DM-11). */
  public rejoinButton(): Locator {
    return this.page.getByRole("button", { name: "Join again", exact: true });
  }

  /** The outline link of the left page (DM-11). */
  public homeLink(): Locator {
    return this.page.getByRole("link", { name: "Home page", exact: true });
  }

  /** Opens the menu with a click and returns when the dialog is there. */
  public async openMenu(): Promise<void> {
    await this.button().click();
    await this.dialog().waitFor();
  }

  /** Waits until the stage has the scale the viewport asks for, so the boxes of its controls are final. */
  public async waitForStageScale(viewport: MenuViewport): Promise<void> {
    const stage = this.page.getByTestId("fixed-stage").first();
    await stage.waitFor();
    await this.page.waitForFunction(
      ([width, height]): boolean => {
        const element = document.querySelector<HTMLElement>("[data-testid='fixed-stage']");
        if (element === null) {
          return false;
        }
        const own = Number.parseFloat(element.style.width);
        const ownHeight = Number.parseFloat(element.style.height);
        const wanted = Math.min(width / own, height / ownHeight);
        return Math.abs(element.getBoundingClientRect().width / own - wanted) < 0.001;
      },
      [viewport.width, viewport.height] as const,
    );
  }

  /** The box of the menu button. */
  public async buttonBox(): Promise<MenuPageBox> {
    const box = await this.button().boundingBox();
    return box ?? { x: 0, y: 0, width: 0, height: 0 };
  }

  /** The boxes of every control inside the fixed stage that has a size: hotspots, buttons and fields (DM-13). */
  public async stageControlBoxes(): Promise<readonly MenuPageBox[]> {
    return this.page.evaluate((selector: string): MenuPageBox[] => {
      const stage = document.querySelector("[data-testid='fixed-stage']");
      if (stage === null) {
        return [];
      }
      return [...stage.querySelectorAll(selector)]
        .map((element) => element.getBoundingClientRect())
        .filter((rect) => rect.width > 0 && rect.height > 0)
        .map((rect) => ({ x: rect.x, y: rect.y, width: rect.width, height: rect.height }));
    }, STAGE_CONTROLS);
  }
}

/** Whether two boxes share any area. */
export function boxesIntersect(first: MenuPageBox, second: MenuPageBox): boolean {
  return (
    first.x < second.x + second.width &&
    second.x < first.x + first.width &&
    first.y < second.y + second.height &&
    second.y < first.y + first.height
  );
}
