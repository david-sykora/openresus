import { AppError } from "@openresus/kernel";

import type { ThemeName } from "../theme/theme-name.js";

/**
 * The files of the picture set (`tools/landing-pictures`). The glob gives every file
 * its address; nothing is requested until an `<img>` or a preload uses one (LN-20).
 */
const FILES: ReadonlyMap<string, string> = new Map(
  Object.entries(
    import.meta.glob<string>("./pictures/*.webp", {
      eager: true,
      query: "?url",
      import: "default",
    }),
  ),
);

/** The views of the app the landing page shows. */
export type LandingView =
  "session-setup" | "panel-patient" | "panel-devices" | "panel-scenario" | "panel-debriefing";

/**
 * The five device pictures, as in the file names: the fronts of four models and the screen of
 * MonitorG1, which has no front art.
 */
export type LandingDevice = "c3" | "l15" | "b8" | "d3" | "g1";

/** The languages the pictures exist in. */
export type PictureLocale = "en" | "cs" | "uk";

/** The theme and the language a picture is shown in. */
export interface PictureLook {
  readonly theme: ThemeName;
  readonly locale: PictureLocale;
}

/** A picture of the set with what an `<img>` needs (LN-21). */
export interface PictureSource {
  /**
   * What the picture shows, without the theme and the language: the view or the device. A swap to
   * another subject that fails shows the alt text, a swap of the same subject keeps the old picture
   * (it shows the same thing, LN-20, LN-23).
   */
  readonly subject: string;
  /** `srcset` of the 640 px and 1280 px files, `640w` and `1280w`; the 1800 px file is never in it. */
  readonly srcset: string;
  /** The 640 px file, the `src` for a browser without `srcset`. */
  readonly src: string;
  /** The file the large view loads (LN-24): the 1800 px file of a view, the 1280 px file of a device. */
  readonly large: string;
  /** Intrinsic size of the 1280 px file, for the `width` and `height` attributes (LN-21). */
  readonly width: number;
  readonly height: number;
}

/** Machine-readable reason of a {@link PictureSetError}. */
export type PictureSetErrorCode = "PICTURE_MISSING";

/** Thrown when a file of the picture set is not in the build. */
export class PictureSetError extends AppError<PictureSetErrorCode> {}

/** Width of the pictures in `srcset` (LN-21). */
const SMALL_WIDTH = 640;
const MEDIUM_WIDTH = 1280;

/** The width of the picture of a view in the dialog (LN-24). */
const LARGE_WIDTH = 1800;

/** The size of a view picture at 1280 px: 16 to 10. */
const VIEW_SIZE = { width: MEDIUM_WIDTH, height: 800 } as const;

/** The pixel size of a picture file. */
interface PictureSize {
  readonly width: number;
  readonly height: number;
}

/**
 * The size of the 1280 px file of each device picture; the files have the proportions of the
 * device, so the five differ. MonitorG1 is its landscape stage of 1280 x 720 px. `pictures.test.ts` compares them with the files.
 */
function deviceSize(device: LandingDevice): PictureSize {
  switch (device) {
    case "c3":
      return { width: MEDIUM_WIDTH, height: 908 };
    case "l15":
      return { width: MEDIUM_WIDTH, height: 798 };
    case "b8":
      return { width: MEDIUM_WIDTH, height: 1198 };
    case "d3":
      return { width: MEDIUM_WIDTH, height: 1062 };
    case "g1":
      return { width: MEDIUM_WIDTH, height: 720 };
    default: {
      const unexpected: never = device;
      return unexpected;
    }
  }
}

/**
 * The address of a file of the set in the build.
 *
 * @param fileName - For example `panel-patient-light-en-640.webp`.
 * @throws {PictureSetError} When the file is not in the build.
 */
export function pictureUrl(fileName: string): string {
  const url = FILES.get(`./pictures/${fileName}`);
  if (url === undefined) {
    throw new PictureSetError("PICTURE_MISSING", `The picture ${fileName} is not in the build.`);
  }
  return url;
}

function srcsetOf(small: string, medium: string): string {
  return `${small} ${String(SMALL_WIDTH)}w, ${medium} ${String(MEDIUM_WIDTH)}w`;
}

/**
 * The sources of a view in a theme and language (LN-20, LN-21): `<view>-<theme>-<locale>-<width>.webp`.
 *
 * @throws {PictureSetError} When a file is missing.
 */
export function viewSource(view: LandingView, look: PictureLook): PictureSource {
  const name = (width: number): string =>
    `${view}-${look.theme}-${look.locale}-${String(width)}.webp`;
  const small = pictureUrl(name(SMALL_WIDTH));
  const medium = pictureUrl(name(MEDIUM_WIDTH));
  return {
    subject: view,
    srcset: srcsetOf(small, medium),
    src: small,
    large: pictureUrl(name(LARGE_WIDTH)),
    ...VIEW_SIZE,
  };
}

/**
 * The sources of a device front, the same in every theme and language:
 * `monitor-<id>-device-<width>.webp`. The large view shows the 1280 px file (LN-24).
 *
 * @throws {PictureSetError} When a file is missing.
 */
export function deviceSource(device: LandingDevice): PictureSource {
  const name = (width: number): string => `monitor-${device}-device-${String(width)}.webp`;
  const small = pictureUrl(name(SMALL_WIDTH));
  const medium = pictureUrl(name(MEDIUM_WIDTH));
  return {
    subject: `monitor-${device}`,
    srcset: srcsetOf(small, medium),
    src: small,
    large: medium,
    ...deviceSize(device),
  };
}

/** The language a picture is shown in: Czech for Czech, Ukrainian for Ukrainian, English for every other language of the app. */
export function pictureLocaleOf(appLocale: string): PictureLocale {
  if (appLocale === "cs" || appLocale === "uk") {
    return appLocale;
  }
  return "en";
}

/** The views of the tabs of step 3, in display order. */
export const PANEL_VIEWS = ["panel-patient", "panel-devices", "panel-scenario"] as const;

/** One tab of step 3. */
export type PanelView = (typeof PANEL_VIEWS)[number];

/** The device pictures of the tabs of step 2, in display order; MonitorG1 is the fifth. */
export const DEVICES = ["c3", "l15", "b8", "d3", "g1"] as const;

/** The proportions (width over height) of a device front, for its box and its `sizes` (LN-21). */
export function deviceAspect(device: LandingDevice): number {
  const { width, height } = deviceSize(device);
  return width / height;
}

/**
 * The sources of the device front of a model of the registry by its device id (`monitor-<id>`), the
 * same files as {@link deviceSource}; `undefined` for a model that has no picture in the set, for
 * example a device added later (MP-31, MP-34).
 *
 * @param deviceId - The id of the model, for example `monitor-l15`.
 * @throws {PictureSetError} When a file of a model of the set is missing.
 */
export function deviceSourceOfId(deviceId: string): PictureSource | undefined {
  const device = DEVICES.find((candidate) => `monitor-${candidate}` === deviceId);
  return device === undefined ? undefined : deviceSource(device);
}
