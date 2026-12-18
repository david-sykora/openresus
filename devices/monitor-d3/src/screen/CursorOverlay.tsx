import { Show } from "solid-js";

import { boxOf } from "./layout.js";
import { ScreenText } from "./ScreenText.js";
import { BoxOutline, BoxRect } from "./Shapes.js";
import { centredBaselineOf } from "./text-position.js";
import { baselineOf } from "./typography.js";

import type { CursorView } from "./overlay-model.js";
import type { PaletteColours } from "./palette.js";
import type { Component } from "solid-js";

/** Props of {@link CursorOverlay}. */
export interface CursorOverlayProps {
  readonly view: CursorView;
  readonly colours: PaletteColours;
}

/** The outline of the cursor is 2 px, the line inside it 1 px (D3-SCR-059). */
const OUTLINE_PX = 2;
const INNER_PX = 1;

/** A pacer field in focus or in edit: a filled box in `pacerFocusFill` with a 1 px outline in `pacerFocusEdge` on its inner edge and its text or digits in `pacerFocusText` over it (D3-PAC-019, D3-SCR-050). */
const PacerFieldCursor: Component<CursorOverlayProps> = (props) => (
  <>
    <BoxRect box={props.view.box} fill={props.colours.pacerFocusFill} testId="cursor-pacer-fill" />
    <BoxOutline
      box={props.view.box}
      colour={props.colours.pacerFocusEdge}
      widthPx={INNER_PX}
      testId="cursor-pacer-edge"
    />
    <Show when={props.view.pacerText}>
      {(look) => (
        <ScreenText
          typeClass={look().typeClass}
          x={look().x}
          y={baselineOf(look().capTop, look().typeClass)}
          fill={props.colours.pacerFocusText}
          anchor={look().anchor}
          fitWidth={look().fitWidth}
          testId="cursor-pacer-text"
        >
          {look().text}
        </ScreenText>
      )}
    </Show>
  </>
);

/** Any other element in focus: the outline, and in edit the filled box with the shown value (D3-SCR-059, D3-SCR-063). */
const OutlinedCursor: Component<CursorOverlayProps> = (props) => (
  <>
    <Show when={props.view.edit}>
      {(edit) => (
        <>
          <BoxRect
            box={props.view.box}
            fill={props.colours.focusEditFill}
            testId="cursor-edit-fill"
          />
          <ScreenText
            typeClass={edit().typeClass}
            x={edit().centreX}
            y={centredBaselineOf(props.view.box, edit().typeClass)}
            fill={props.colours.focusEditText}
            anchor="middle"
            testId="cursor-edit-text"
          >
            {edit().text}
          </ScreenText>
        </>
      )}
    </Show>
    <BoxOutline
      box={props.view.box}
      colour={props.colours.focus}
      widthPx={OUTLINE_PX}
      testId="cursor-outline"
    />
    <BoxOutline
      box={boxOf(
        props.view.box.left + OUTLINE_PX,
        props.view.box.top + OUTLINE_PX,
        props.view.box.right - OUTLINE_PX,
        props.view.box.bottom - OUTLINE_PX,
      )}
      colour={props.colours.focusInner}
      widthPx={INNER_PX}
      testId="cursor-inner"
    />
  </>
);

/**
 * The cursor (D3-SCR-059, D3-SCR-063, D3-SCR-050): a 2 px outline in `focus` on the edges of the
 * focus box with a 1 px line in `focusInner` just inside it, the content unchanged; in edit the box
 * is filled `focusEditFill` with the shown value in `focusEditText` and the outline stays; a pacer
 * field is a filled box in `pacerFocusFill` with a 1 px outline in `pacerFocusEdge` instead of the
 * cursor outline, with its text or digits in `pacerFocusText` over it (D3-PAC-019).
 */
export const CursorOverlay: Component<CursorOverlayProps> = (props) => (
  <g
    data-testid="cursor"
    data-cursor={props.view.id}
    data-editing={props.view.editing ? "true" : "false"}
  >
    <Show when={props.view.pacerField} fallback={<OutlinedCursor {...props} />}>
      <PacerFieldCursor {...props} />
    </Show>
  </g>
);
