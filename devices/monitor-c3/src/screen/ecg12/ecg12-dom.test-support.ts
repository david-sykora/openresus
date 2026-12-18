/** A rectangle of the markup as the tests read it. */
export interface RectView {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly fill: string | null;
}

/** A text of the markup as the tests read it. */
export interface TextView {
  readonly content: string;
  readonly x: number;
  readonly y: number;
  readonly anchor: string | null;
  readonly fill: string | null;
  readonly className: string | null;
  readonly size: number;
}

function numberOf(element: Element, name: string): number {
  return Number(element.getAttribute(name));
}

/**
 * Reads a rectangle element.
 *
 * @param element - A `rect`.
 * @returns Its position, size and fill.
 */
export function rectView(element: Element): RectView {
  return {
    x: numberOf(element, "x"),
    y: numberOf(element, "y"),
    width: numberOf(element, "width"),
    height: numberOf(element, "height"),
    fill: element.getAttribute("fill"),
  };
}

/**
 * The rectangles under an element, in document order.
 *
 * @param element - The parent.
 * @returns The rectangles.
 */
export function rectsIn(element: Element): readonly RectView[] {
  return [...element.querySelectorAll("rect")].map(rectView);
}

/**
 * Reads a text element.
 *
 * @param element - A `text`.
 * @returns Its content, anchor point, colour, face class and size.
 */
export function textView(element: Element): TextView {
  return {
    content: element.textContent,
    x: numberOf(element, "x"),
    y: numberOf(element, "y"),
    anchor: element.getAttribute("text-anchor"),
    fill: element.getAttribute("fill"),
    className: element.getAttribute("class"),
    size: numberOf(element, "font-size"),
  };
}

/**
 * The texts under an element, in document order.
 *
 * @param element - The parent.
 * @returns The texts.
 */
export function textsIn(element: Element): readonly TextView[] {
  return [...element.querySelectorAll("text")].map(textView);
}

/**
 * The text with a content under an element.
 *
 * @param element - The parent.
 * @param content - The exact text.
 * @returns The text.
 * @throws {Error} When there is none.
 */
export function textOf(element: Element, content: string): TextView {
  const found = textsIn(element).find((text) => text.content === content);
  if (found === undefined) {
    throw new Error(`No text "${content}"`);
  }
  return found;
}

/**
 * A value a test expects to exist.
 *
 * @param value - The value or `undefined`.
 * @returns The value.
 * @throws {Error} When it is `undefined`.
 */
export function must<TItem>(value: TItem | undefined): TItem {
  if (value === undefined) {
    throw new Error("The screen does not draw what the test looks for");
  }
  return value;
}
