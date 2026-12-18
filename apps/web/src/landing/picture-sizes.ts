/**
 * The `sizes` of the pictures (LL-29, successor of LN-21): the width the picture really has at each
 * breakpoint, so the browser picks the 640 px or the 1280 px file for the column it draws, not for
 * the window.
 *
 * The numbers come from the layout of the opened "How it works" region (`LandingPage`'s frame,
 * `LandingHowItWorks`, `HowStep`). Below `--split` (1100 px) the region is the centred column of the
 * page: the window less a side margin on each side (16 px at 360 px, 24 px from 390 px, the same
 * `clamp` as the frame of the page), at most 440 px, the width of the first screen. From `--split`
 * the frame is at most 1392 px wide with 96 px of side padding, and every step is two equal columns
 * with a gap of 64 px, so the picture column is half of the room that is left. A view picture sits
 * in a frame with a 1 px edge on each side. The journey `LL-29` measures every picture at many
 * widths against these strings.
 */

/** Width at which the layout of a step has two columns (`--split`). */
const SPLIT_PX = 1100;

/** The widest the column of the page is below `--split`, the width of the first screen. */
const PHONE_COLUMN_MAX_PX = 440;

/** The side margin below `--split`: 16 px at 360 px, 24 px from 390 px, as the frame of the page. */
const PHONE_MARGIN = "clamp(16px, calc(100vw * 4 / 15 - 80px), 24px)";

/** The widest the frame of the page is from `--split`, its side padding and the gap of a step's columns. */
const WIDE_FRAME_MAX_PX = 1392;
const WIDE_SIDE_PADDING_PX = 96;
const WIDE_COLUMN_GAP_PX = 64;

/** What the two side paddings and the gap take from the frame, in pixels. */
const WIDE_CHROME_PX = 2 * WIDE_SIDE_PADDING_PX + WIDE_COLUMN_GAP_PX;

/** The 1 px edge of the frame of a picture, on each side. */
const FRAME_EDGE_PX = 2;

/** The picture column below `--split`, as a CSS length. */
const NARROW_COLUMN = `min(calc(100vw - 2 * ${PHONE_MARGIN}), ${String(PHONE_COLUMN_MAX_PX)}px)`;

/** The picture column from `--split`, as a CSS length: half of the frame less its padding and the gap. */
const WIDE_COLUMN = `calc((min(100vw, ${String(WIDE_FRAME_MAX_PX)}px) - ${String(WIDE_CHROME_PX)}px) / 2)`;

/** `sizes` of a view picture in its frame (LL-29). */
export const FRAMED_PICTURE_SIZES = `(min-width: ${String(SPLIT_PX)}px) calc(${WIDE_COLUMN} - ${String(FRAME_EDGE_PX)}px), calc(${NARROW_COLUMN} - ${String(FRAME_EDGE_PX)}px)`;

/** The two heights of the box of a device picture, in pixels: 18.75 rem on a phone, 25 rem from `--split` (LL-25). */
const DEVICE_BOX_HEIGHT_PX = { narrow: 300, wide: 400 } as const;

/**
 * `sizes` of a device picture of the proportions `aspect` (width over height) (LL-29): the picture
 * is as wide as the column or as the height of the box allows, whichever is less.
 */
export function deviceSizes(aspect: number): string {
  const wide = `min(${WIDE_COLUMN}, ${String(Math.round(DEVICE_BOX_HEIGHT_PX.wide * aspect))}px)`;
  const narrow = `min(${NARROW_COLUMN}, ${String(Math.round(DEVICE_BOX_HEIGHT_PX.narrow * aspect))}px)`;
  return `(min-width: ${String(SPLIT_PX)}px) ${wide}, ${narrow}`;
}
