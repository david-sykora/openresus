/** The five views of the app on the landing page, in the order the tool makes them. */
export const VIEWS = [
  "session-setup",
  "panel-patient",
  "panel-devices",
  "panel-scenario",
  "panel-debriefing",
] as const;

/** One view of the app. */
export type ViewId = (typeof VIEWS)[number];

/** The two colour themes of the app (ADR 0020). */
export const THEMES = ["light", "dark"] as const;

/** `"light"` or `"dark"`. */
export type PictureTheme = (typeof THEMES)[number];

/** The three languages of the app, in the order `en`, `cs`, `uk`. */
export const PICTURE_LOCALES = ["en", "cs", "uk"] as const;

/** `"en"`, `"cs"` or `"uk"`. */
export type PictureLocale = (typeof PICTURE_LOCALES)[number];

/** The widths of a view picture in pixels: the two of `srcset` and the large one of the dialog. */
export const VIEW_WIDTHS = [640, 1280, 1800] as const;

/** One width of a view picture. */
export type ViewWidth = (typeof VIEW_WIDTHS)[number];

/**
 * The five device pictures, as they are in the file names `monitor-<id>-device-<width>`:
 * the fronts of MonitorC3, MonitorL15, MonitorB8 and MonitorD3 and the screen of MonitorG1.
 */
export const DEVICE_IDS = ["c3", "l15", "b8", "d3", "g1"] as const;

/** `"c3"`, `"l15"`, `"b8"`, `"d3"` or `"g1"`. */
export type DevicePictureId = (typeof DEVICE_IDS)[number];

/**
 * The devices whose picture is their whole screen, not a cut-out front: MonitorG1 has no front
 * art, so its picture is its landscape stage of 1280 x 720 px, 16 to 9, opaque and not framed.
 */
export const SCREEN_DEVICE_IDS: readonly DevicePictureId[] = ["g1"];

/** The proportions of the picture of a screen device: 16 to 9. */
export const SCREEN_ASPECT = { width: 16, height: 9 } as const;

/** The widths of a device picture in pixels. */
export const DEVICE_WIDTHS = [640, 1280] as const;

/** One width of a device picture. */
export type DeviceWidth = (typeof DEVICE_WIDTHS)[number];

/** The capture size of every view, in CSS pixels, at the density of {@link CAPTURE_DENSITY}. */
export const CAPTURE_VIEWPORT = { width: 1440, height: 900 } as const;

/** The pixel density of the capture. */
export const CAPTURE_DENSITY = 2;

/** The proportions of a view picture: 16 to 10. */
export const VIEW_ASPECT = { width: 16, height: 10 } as const;

/** Largest file of a view picture by width, in bytes: 35, 90 and 160 kB. */
export function viewMaxBytes(width: ViewWidth): number {
  switch (width) {
    case 640:
      return 35_000;
    case 1280:
      return 90_000;
    case 1800:
      return 160_000;
    default: {
      const unexpected: never = width;
      return unexpected;
    }
  }
}

/** Largest file of a device picture by width, in bytes: 60 and 120 kB. */
export function deviceMaxBytes(width: DeviceWidth): number {
  switch (width) {
    case 640:
      return 60_000;
    case 1280:
      return 120_000;
    default: {
      const unexpected: never = width;
      return unexpected;
    }
  }
}

/** The quality the encoder starts with, 0 to 1. */
export const WEBP_QUALITY = 0.85;

/** The lowest quality the encoder goes down to, to reach the limit of a file. */
export const WEBP_MIN_QUALITY = 0.75;

/** Extension of every file of the set. */
export const PICTURE_EXTENSION = ".webp";

/** A view picture: the view in one theme and language at one width. */
export interface ViewPictureSpec {
  readonly kind: "view";
  readonly view: ViewId;
  readonly theme: PictureTheme;
  readonly locale: PictureLocale;
  readonly width: ViewWidth;
  /** The exact height of the picture, 16 to 10. */
  readonly height: number;
  readonly fileName: string;
  readonly maxBytes: number;
}

/**
 * A device picture at one width, one for all themes and languages: the front of a device, or for
 * MonitorG1, which has no front art, its screen.
 */
export interface DevicePictureSpec {
  readonly kind: "device";
  readonly device: DevicePictureId;
  readonly width: DeviceWidth;
  /** The exact height of the picture of a screen device, 16 to 9; absent for a front, which has the proportions of the art. */
  readonly height?: number;
  readonly fileName: string;
  readonly maxBytes: number;
}

/** One picture of the set. */
export type PictureSpec = ViewPictureSpec | DevicePictureSpec;

/** The height of a view picture of `width` pixels: 640 gives 400, 1280 gives 800, 1800 gives 1125. */
export function viewHeight(width: number): number {
  return Math.round((width * VIEW_ASPECT.height) / VIEW_ASPECT.width);
}

/** The height of the picture of a screen device of `width` pixels: 640 gives 360, 1280 gives 720. */
export function screenHeight(width: number): number {
  return Math.round((width * SCREEN_ASPECT.height) / SCREEN_ASPECT.width);
}

/** The file name of a view picture, `<view>-<theme>-<locale>-<width>.webp`. */
export function viewFileName(
  view: ViewId,
  theme: PictureTheme,
  locale: PictureLocale,
  width: ViewWidth,
): string {
  return `${view}-${theme}-${locale}-${String(width)}${PICTURE_EXTENSION}`;
}

/** The file name of a device picture, `monitor-<id>-device-<width>.webp`. */
export function deviceFileName(device: DevicePictureId, width: DeviceWidth): string {
  return `monitor-${device}-device-${String(width)}${PICTURE_EXTENSION}`;
}

/** The pictures of one view, in order: theme, then language, then width. */
export function viewPictures(view: ViewId): readonly ViewPictureSpec[] {
  return THEMES.flatMap((theme) =>
    PICTURE_LOCALES.flatMap((locale) =>
      VIEW_WIDTHS.map((width): ViewPictureSpec => ({
        kind: "view",
        view,
        theme,
        locale,
        width,
        height: viewHeight(width),
        fileName: viewFileName(view, theme, locale, width),
        maxBytes: viewMaxBytes(width),
      })),
    ),
  );
}

/** The pictures of one device front, or of the screen of a screen device, by width. */
export function devicePictures(device: DevicePictureId): readonly DevicePictureSpec[] {
  return DEVICE_WIDTHS.map((width): DevicePictureSpec => ({
    kind: "device",
    device,
    width,
    ...(SCREEN_DEVICE_IDS.includes(device) ? { height: screenHeight(width) } : {}),
    fileName: deviceFileName(device, width),
    maxBytes: deviceMaxBytes(width),
  }));
}

/** Every picture of the landing set: 5 views x 2 themes x 3 languages x 3 widths and 5 devices x 2 widths. */
export function allPictures(): readonly PictureSpec[] {
  return [...VIEWS.flatMap(viewPictures), ...DEVICE_IDS.flatMap(devicePictures)];
}
