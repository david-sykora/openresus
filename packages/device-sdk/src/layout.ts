/**
 * A rectangle in stage px: the top-left corner and the size.
 * All coordinates use the device stage as origin (see `docs/architecture/ui-rendering.md`).
 */
export interface LayoutRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Outline of a layout element: `ellipse` fills the box with an ellipse, `rect` is the plain box. */
export type LayoutShape = "rect" | "ellipse";

/** A named hotspot of a device, as computed by `tools/layout-codegen` from the layout SVG. */
export interface LayoutElement extends LayoutRect {
  /** The element ID in the layout SVG; the contract between art and code. */
  readonly id: string;
  readonly shape: LayoutShape;
}

/**
 * The generated layout of one device.
 *
 * @typeParam TElementId - Union of the declared element IDs of the device.
 */
export interface DeviceLayout<TElementId extends string> {
  /** The stage rectangle the SVG view box is mapped onto. */
  readonly stage: LayoutRect;
  /** The device image; it may extend beyond the stage rectangle. */
  readonly image: LayoutRect;
  readonly elements: Readonly<Record<TElementId, LayoutElement>>;
}
