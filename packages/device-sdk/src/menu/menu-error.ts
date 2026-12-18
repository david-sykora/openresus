import { AppError } from "@openresus/kernel";

/**
 * Machine-readable reason of a {@link MenuError}.
 *
 * - `INVALID_MENU`: a menu definition breaks a rule (no items, duplicate or malformed ID, bad initial row, bad choice list or range).
 * - `INVALID_VALUE`: a value given for a value item is not one of its choices or outside its range, or names no value item.
 * - `INVALID_EVENT`: a `rotate` event has a delta that is not an integer.
 */
export type MenuErrorCode = "INVALID_MENU" | "INVALID_VALUE" | "INVALID_EVENT";

/** Error of the menu model. Branch on {@link MenuError.code}, never on the message. */
export class MenuError extends AppError<MenuErrorCode> {}
