/**
 * The `sizes` of the device picture in the band of a picker card (MP-31): the width the picture
 * really has, so the browser picks the 640 px or the 1280 px file for the card it draws, not for the
 * window. The numbers are those of `DevicePickerPage.module.css` and `PickerRow.module.css`: below
 * `--split` (1100 px) the card is the centred column of the page, the window less a side margin on
 * each side (16 px at 360 px, 24 px from 390 px, the `clamp` of the frame of the page), at most
 * 440 px; from `--split` the card is half of the 880 px block less its 16 px gap. The picture is
 * the card less its 2 px frame on each side and the side padding of the band (20 px on a phone,
 * 28 px from `--split`, MP-29). The journey `MP-31` measures the picture against this string.
 */

/** Width at which the picker has two columns (`--split`). */
const SPLIT_PX = 1100;

/** The widest the column of the picker is below `--split`. */
const PHONE_COLUMN_MAX_PX = 440;

/** The side margin of the frame of the page: 16 px at 360 px, 24 px from 390 px. */
const FRAME_MARGIN = "clamp(16px, calc(100vw * 4 / 15 - 80px), 24px)";

/** The block of the picker from `--split` and the gap between its two columns. */
const DESKTOP_BLOCK_PX = 880;
const DESKTOP_GAP_PX = 16;

/** The 2 px frame of a card on each side. */
const CARD_FRAME_PX = 4;

/** The side padding of the band on a phone and from `--split`, on each side (MP-29). */
const PHONE_BAND_PADDING_PX = 20;
const DESKTOP_BAND_PADDING_PX = 28;

/** The width of the picture below `--split`, as a CSS length. */
const PHONE_PICTURE = `calc(min(calc(100vw - 2 * ${FRAME_MARGIN}), ${String(PHONE_COLUMN_MAX_PX)}px) - ${String(CARD_FRAME_PX + 2 * PHONE_BAND_PADDING_PX)}px)`;

/** The width of the picture from `--split`, in pixels: the card is half of the block less the gap. */
const DESKTOP_PICTURE_PX =
  (DESKTOP_BLOCK_PX - DESKTOP_GAP_PX) / 2 - CARD_FRAME_PX - 2 * DESKTOP_BAND_PADDING_PX;

/** `sizes` of the device picture of a picker card (MP-31). */
export const PICKER_BAND_SIZES = `(min-width: ${String(SPLIT_PX)}px) ${String(DESKTOP_PICTURE_PX)}px, ${PHONE_PICTURE}`;
