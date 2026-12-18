import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { backgroundAlpha } from "../src/background-fill.js";
import { opaqueBounds } from "../src/crop-bounds.js";
import { scaleToWidth } from "../src/dimensions.js";
import { encodeWithinLimit } from "../src/encode-within-limit.js";
import {
  decodeCorners,
  decodeEncodedPicture,
  decodeMaskReading,
  decodeSize,
  maskArgument,
} from "../src/encoded-picture.js";
import { pngDimensions } from "../src/image-header.js";
import { backgroundKey } from "../src/key-colour.js";
import { LandingPicturesError } from "../src/landing-pictures-error.js";
import { checkPicture } from "../src/picture-check.js";
import {
  CAPTURE_DENSITY,
  CAPTURE_VIEWPORT,
  SCREEN_ASPECT,
  devicePictures,
  viewPictures,
} from "../src/picture-set.js";
import {
  applyAlphaInBrowser,
  cropInBrowser,
  encodeInBrowser,
  loadInBrowser,
  readAlphaInBrowser,
  readCornersInBrowser,
  readDistanceInBrowser,
} from "./browser-steps.js";

import type { BackgroundOptions } from "../src/background-fill.js";
import type { Dimensions } from "../src/dimensions.js";
import type { PictureInfo } from "../src/picture-check.js";
import type {
  DevicePictureId,
  PictureLocale,
  PictureSpec,
  PictureTheme,
  ViewId,
} from "../src/picture-set.js";
import type { KeyColour } from "./browser-steps.js";
import type { BrowserContext, Page } from "@playwright/test";

/**
 * How the white backdrop of a device front is cut out: colours within 14 of the backdrop
 * count as backdrop, 2 px of the art next to it are cut (they still carry the backdrop colour), the
 * edge is soft over 2 px, and an enclosed opening of at least 1000 px (the handle, the carry rings) is backdrop as well.
 */
const DEVICE_BACKGROUND: BackgroundOptions = {
  tolerance: 14,
  cutPx: 2,
  softPx: 2,
  minEnclosedPixels: 1_000,
};

/**
 * Turns screenshots into the WebP files of the set in a blank page of the browser: the
 * browser decodes the PNG, cuts out the backdrop of a device front, scales it in steps on a canvas
 * and encodes it with `toBlob("image/webp")`. The tool adds no image library.
 */
export class PictureCodec {
  private readonly page: Page;
  private readonly directory: string;
  private size: Dimensions = { width: 1, height: 1 };

  private constructor(page: Page, directory: string) {
    this.page = page;
    this.directory = directory;
  }

  /** Opens the blank page that encodes; `directory` is where the files go. */
  public static async open(context: BrowserContext, directory: string): Promise<PictureCodec> {
    const page = await context.newPage();
    await page.goto("about:blank");
    await mkdir(directory, { recursive: true });
    return new PictureCodec(page, directory);
  }

  /** Closes the blank page. */
  public async close(): Promise<void> {
    await this.page.close();
  }

  /**
   * Writes the three widths of one view in one theme and language from a screenshot of
   * 1440 x 900 CSS pixels at density 2.
   *
   * @throws {LandingPicturesError} When the screenshot has another size or a file breaks a limit.
   */
  public async saveView(
    view: ViewId,
    theme: PictureTheme,
    locale: PictureLocale,
    screenshot: Buffer,
  ): Promise<readonly PictureInfo[]> {
    const size = pngDimensions(screenshot);
    if (
      size.width !== CAPTURE_VIEWPORT.width * CAPTURE_DENSITY ||
      size.height !== CAPTURE_VIEWPORT.height * CAPTURE_DENSITY
    ) {
      throw new LandingPicturesError(
        `The screenshot of ${view} is ${String(size.width)} x ${String(size.height)}, not the capture size.`,
      );
    }
    await this.load(screenshot);
    const specs = viewPictures(view).filter(
      (spec) => spec.theme === theme && spec.locale === locale,
    );
    return this.encodeAll(specs, true);
  }

  /**
   * Writes the two widths of a device front from a screenshot with a transparent page background:
   * the picture is cut to the device, its white backdrop is made transparent where it is connected
   * to the edge, and it is cut again to the art.
   *
   * @throws {LandingPicturesError} When the screenshot has no art or a file breaks a limit.
   */
  public async saveDevice(
    device: DevicePictureId,
    screenshot: Buffer,
  ): Promise<readonly PictureInfo[]> {
    await this.load(screenshot);
    await this.cropToOpaque(device);
    const corners = decodeCorners(await this.page.evaluate(readCornersInBrowser));
    const key = backgroundKey(corners);
    if (key !== undefined) {
      const colour: KeyColour = key;
      const reading = decodeMaskReading(await this.page.evaluate(readDistanceInBrowser, colour));
      const alpha = backgroundAlpha(
        { width: reading.width, height: reading.height, distance: reading.bytes },
        DEVICE_BACKGROUND,
      );
      await this.page.evaluate(applyAlphaInBrowser, maskArgument(alpha));
      await this.cropToOpaque(device);
    }
    return this.encodeAll(devicePictures(device), false);
  }

  /**
   * Writes the two widths of the screen of a screen device (MonitorG1) from a screenshot of
   * its whole page: the stage fills the viewport, so nothing is cut out and nothing is made
   * transparent; the picture is opaque.
   *
   * @throws {LandingPicturesError} When the screenshot is not 16 to 9 or a file breaks a limit.
   */
  public async saveScreen(
    device: DevicePictureId,
    screenshot: Buffer,
  ): Promise<readonly PictureInfo[]> {
    const size = pngDimensions(screenshot);
    if (size.width * SCREEN_ASPECT.height !== size.height * SCREEN_ASPECT.width) {
      throw new LandingPicturesError(
        `The screenshot of the ${device} screen is ${String(size.width)} x ${String(size.height)}, not 16 to 9.`,
      );
    }
    await this.load(screenshot);
    return this.encodeAll(devicePictures(device), true);
  }

  private async load(screenshot: Buffer): Promise<void> {
    this.size = decodeSize(await this.page.evaluate(loadInBrowser, screenshot.toString("base64")));
  }

  /** Cuts the loaded picture to the pixels that are not transparent. */
  private async cropToOpaque(device: string): Promise<void> {
    const reading = decodeMaskReading(await this.page.evaluate(readAlphaInBrowser));
    const bounds = opaqueBounds({
      width: reading.width,
      height: reading.height,
      alpha: reading.bytes,
    });
    if (bounds === undefined) {
      throw new LandingPicturesError(`The screenshot of the ${device} front is fully transparent.`);
    }
    this.size = decodeSize(await this.page.evaluate(cropInBrowser, bounds));
  }

  private async encodeAll(
    specs: readonly PictureSpec[],
    opaque: boolean,
  ): Promise<readonly PictureInfo[]> {
    const infos: PictureInfo[] = [];
    for (const spec of specs) {
      const height = spec.height ?? scaleToWidth(this.size, spec.width).height;
      const encoded = await encodeWithinLimit(
        async (quality) =>
          decodeEncodedPicture(
            await this.page.evaluate(encodeInBrowser, {
              width: spec.width,
              height,
              quality,
              opaque,
            }),
          ),
        spec.maxBytes,
        spec.fileName,
      );
      infos.push(checkPicture(spec, encoded.bytes));
      await writeFile(join(this.directory, spec.fileName), encoded.bytes);
    }
    return infos;
  }
}
