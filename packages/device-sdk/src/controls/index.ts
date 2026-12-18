/**
 * The speed-dial style `RotaryControl` and its pure geometry helpers. This is a
 * subpath entry (`@openresus/device-sdk/controls`) because it contains a Solid
 * component; the package root stays free of JSX so tools can import its types.
 *
 * @packageDocumentation
 */
export { RotaryControl } from "./RotaryControl.js";
export type { RotaryControlProps } from "./RotaryControl.js";
export {
  DEFAULT_CENTRE_RATIO,
  DETENT_DEGREES,
  angleOf,
  createDragTracker,
  isWithinRadius,
  shortestTurn,
} from "./rotary-geometry.js";
export type { DragTracker } from "./rotary-geometry.js";
