/**
 * The next index of a roving control (tabs, menu, segmented control) for one key.
 * `undefined` means the key does not move the selection.
 */
export function nextRovingIndex(current: number, count: number, key: string): number | undefined {
  if (count <= 0) {
    return undefined;
  }
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return (current + 1) % count;
    case "ArrowLeft":
    case "ArrowUp":
      return (current - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return undefined;
  }
}

/** The item at `index`, without indexing the array (the security lint rejects that). */
export function itemAt<TItem>(items: readonly TItem[], index: number): TItem | undefined {
  let found: TItem | undefined;
  let cursor = 0;
  for (const item of items) {
    if (cursor === index) {
      found = item;
    }
    cursor += 1;
  }
  return found;
}

/**
 * Moves the focus along the radios (`role="radio"`) of a group with the arrow keys, Home and End;
 * the handler of `keydown` on the group of a radio group of cards. Space and Enter press
 * the focused card, so they are left alone.
 *
 * @param event - The `keydown` event of the group.
 */
export function moveRadioFocus(event: KeyboardEvent): void {
  const group = event.currentTarget;
  if (!(group instanceof HTMLElement)) {
    return;
  }
  const radios = Array.from(group.querySelectorAll<HTMLElement>("[role='radio']"));
  const current = radios.findIndex((radio) => radio === document.activeElement);
  const next = nextRovingIndex(Math.max(current, 0), radios.length, event.key);
  if (next !== undefined) {
    event.preventDefault();
    itemAt(radios, next)?.focus();
  }
}

/** Tolerance, in step units, when a typed decimal is placed on the grid of a fractional step. */
const GRID_TOLERANCE = 1e-9;

/** Whether a step is a whole number (the entry then takes whole numbers only). */
function isWholeStep(step: number): boolean {
  return Number.isInteger(step);
}

/** The digits after the decimal point of a fractional step such as 0.1 or 0.25. */
function stepDigits(step: number): number {
  let digits = 0;
  while (
    digits < MAX_STEP_DIGITS &&
    Math.abs(step * 10 ** digits - Math.round(step * 10 ** digits)) > GRID_TOLERANCE
  ) {
    digits += 1;
  }
  return digits;
}

/** The most digits of a fractional step that the entry rounds to. */
const MAX_STEP_DIGITS = 6;

/** Whether a text is a plain decimal number: digits, an optional minus sign and at most one point with digits after it. */
function isPlainDecimal(text: string): boolean {
  const [whole = "", fraction, extra] = text.split(".");
  return (
    /^-?\d+$/u.test(whole) &&
    (fraction === undefined || /^\d+$/u.test(fraction)) &&
    extra === undefined
  );
}

/** A whole-number entry inside the inclusive range. */
function parseWholeEntry(text: string, min: number, max: number): number | undefined {
  if (!/^-?\d+$/u.test(text)) {
    return undefined;
  }
  const value = Number.parseInt(text, 10);
  return value >= min && value <= max ? value : undefined;
}

/** A decimal entry on the grid of a fractional step counted from `min`, compared in step units. */
function parseGridEntry(text: string, min: number, max: number, step: number): number | undefined {
  if (!isPlainDecimal(text)) {
    return undefined;
  }
  const value = Number(text);
  const units = (value - min) / step;
  if (value < min || value > max || Math.abs(units - Math.round(units)) > GRID_TOLERANCE) {
    return undefined;
  }
  return Number(value.toFixed(stepDigits(step)));
}

/**
 * Parses a stepper entry inside the inclusive range. With a whole step (the default) the entry is a
 * whole number; with a fractional step (0.1) it is a number on the grid of the step counted from
 * `min`, written with or without decimals (`36.5`, `37`), compared in step units with a
 * tolerance, never by a floating point remainder. Anything else is rejected so the previous value
 * stays.
 */
export function parseStepperEntry(
  text: string,
  min: number,
  max: number,
  step = 1,
): number | undefined {
  return isWholeStep(step) ? parseWholeEntry(text, min, max) : parseGridEntry(text, min, max, step);
}
