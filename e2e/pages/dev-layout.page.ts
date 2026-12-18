import type { JSHandle, Locator, Page } from "@playwright/test";

/** The transform that `FixedStage` applies to the stage box, read from the rendered page. */
export interface StageTransform {
  /** Uniform scale factor. */
  readonly scale: number;
  /** Horizontal offset of the scaled stage in viewport px. */
  readonly offsetX: number;
  /** Vertical offset of the scaled stage in viewport px. */
  readonly offsetY: number;
}

/** Centre of an element in viewport px. */
export interface ViewportPoint {
  readonly x: number;
  readonly y: number;
}

/** What a hotspot reported. */
export type HotspotEventKind = "down" | "up" | "click";

/** The ID of the hotspot of the ON control. */
export const POWER_BUTTON_ID = "power_button_outline";

/** The text of the overlay after a hotspot event, for example `Last event: power_button_outline down`. */
export function lastEventText(elementId: string, kind: HotspotEventKind): string {
  return `Last event: ${elementId} ${kind}`;
}

/**
 * Page object of the layout developer page `/dev/layout/:deviceId`: the device
 * image on the fixed stage with every hotspot, and the overlay with the last
 * hotspot event. Texts are the English catalogue (the config pins the locale).
 */
export class DevLayoutPage {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /** The stage box that is scaled to the viewport. */
  public stage(): Locator {
    return this.page.getByTestId("fixed-stage");
  }

  /** The overlay line with the last hotspot event. */
  public lastEventOverlay(): Locator {
    return this.page.getByRole("status");
  }

  /** The hotspot button of a layout element. */
  public hotspot(elementId: string): Locator {
    return this.page.getByRole("button", { name: `Hotspot ${elementId}` });
  }

  /** Opens the page for a device and waits until the stage, fonts and device image are ready. */
  public async open(deviceId: string): Promise<void> {
    await this.page.goto(`/dev/layout/${deviceId}`);
    await this.stage().waitFor();
    await this.waitForFontsAndImage(deviceId);
  }

  /** Resizes the viewport; the stage follows asynchronously, so wait with `stageTransform`. */
  public async resize(width: number, height: number): Promise<void> {
    await this.page.setViewportSize({ width, height });
  }

  /** The stage transform as rendered right now. */
  public async stageTransform(): Promise<StageTransform> {
    // The scale is the transform of the stage, the centring offset is its `left` and `top` (ADR 0026).
    return this.stage().evaluate((element: HTMLElement): StageTransform => {
      const style = getComputedStyle(element);
      return {
        scale: new DOMMatrix(style.transform).a,
        offsetX: Number.parseFloat(style.left),
        offsetY: Number.parseFloat(style.top),
      };
    });
  }

  /** The centre of a hotspot in viewport px. */
  public async hotspotCentre(elementId: string): Promise<ViewportPoint> {
    const box = await this.hotspot(elementId).boundingBox();
    if (box === null) {
      throw new Error(`Hotspot ${elementId} has no box (it is not visible).`);
    }
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  /**
   * Starts recording every text the overlay shows, in order. Reading the
   * recording afterwards proves intermediate states such as `up`, which the
   * following `click` replaces within the same input event.
   */
  public async recordOverlayTexts(): Promise<JSHandle<string[]>> {
    return this.lastEventOverlay().evaluateHandle((overlay: HTMLElement): string[] => {
      const texts: string[] = [overlay.textContent];
      const observer = new MutationObserver(() => {
        texts.push(overlay.textContent);
      });
      observer.observe(overlay, { childList: true, characterData: true, subtree: true });
      return texts;
    });
  }

  /** Presses the pointer on a hotspot's centre and releases it there. */
  public async pressAndRelease(elementId: string): Promise<void> {
    const centre = await this.hotspotCentre(elementId);
    await this.page.mouse.move(centre.x, centre.y);
    await this.page.mouse.down();
    await this.lastEventOverlay()
      .filter({ hasText: `${elementId} down` })
      .waitFor();
    await this.page.mouse.up();
    await this.lastEventOverlay()
      .filter({ hasText: `${elementId} click` })
      .waitFor();
  }

  private async waitForFontsAndImage(deviceId: string): Promise<void> {
    await this.page.evaluate(async (): Promise<void> => {
      await document.fonts.ready;
    });
    const image = this.page.getByRole("img", { name: `Front image of ${deviceId}` });
    await image.evaluate((element: HTMLImageElement): Promise<void> => element.decode());
  }
}
