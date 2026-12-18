import { SOFTKEY_LINE, slotCentre, slotSpan } from "./geometry.js";
import { TAB_HEIGHT_PX, TAB_PADDING_PX, TAB_TOP_OFFSET_PX } from "./pacer-layout.js";
import { textWidthPx } from "./text-metrics.js";

import type { SoftkeySlot } from "../menus/softkey-menu.js";
import type { Component } from "solid-js";

/** The horizontal span of a tab in the softkey line. */
export interface TabSpan {
  readonly x: number;
  readonly width: number;
}

/**
 * The span of the tab of a label (C3-PAC-015): the slot, or when the label needs more room a box
 * with {@link TAB_PADDING_PX} on both sides centred on the slot (`Continue pacing`, about
 * x 253..378).
 *
 * @param slot - The softkey 1 to 7.
 * @param content - The text of the label.
 * @returns The first x and the width of the box.
 */
export function tabSpanOf(slot: SoftkeySlot, content: string): TabSpan {
  const span = slotSpan(slot);
  const needed = textWidthPx(content) + 2 * TAB_PADDING_PX;
  return needed <= span.width
    ? { x: span.x, width: span.width }
    : { x: slotCentre(slot) - needed / 2, width: needed };
}

/** Props of {@link SoftkeyTab}. */
export interface SoftkeyTabProps {
  readonly slot: SoftkeySlot;
  /** The text of the label, which sets the width of a wide tab. */
  readonly content: string;
  readonly fill: string;
}

/** The filled tab behind a label of the pacer panel: a box of the slot width and 20 px high (C3-PAC-015). */
export const SoftkeyTab: Component<SoftkeyTabProps> = (props) => (
  <rect
    data-testid="softkey-tab"
    x={tabSpanOf(props.slot, props.content).x}
    y={SOFTKEY_LINE.y + TAB_TOP_OFFSET_PX}
    width={tabSpanOf(props.slot, props.content).width}
    height={TAB_HEIGHT_PX}
    fill={props.fill}
  />
);
