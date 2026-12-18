import { LIST_ROW_HEIGHT, listBox } from "../screen/panel-layout.js";
import {
  AGE_BOX,
  GENDER_BOX,
  VIEW_BOX,
  keyBoxOfSlot,
  savedRowBox,
} from "../screen/twelve-lead-layout.js";
import {
  savedRowFocusId,
  settingsFieldFocusId,
  viewKeyFocusId,
} from "../twelve-lead/twelve-lead-ids.js";
import { SEX_CHOICES } from "../twelve-lead/twelve-lead-settings.js";

import type { FocusTarget, FocusTargetId, TargetRect } from "../input/focus-target.js";
import type { ScreenBox } from "../screen/layout.js";
import type { TwelveLeadScreenView } from "../twelve-lead/twelve-lead-view.js";
import type { TwelveLeadInputEvent } from "./events.js";

function rectOf(box: ScreenBox): TargetRect {
  return { x: box.left, y: box.top, width: box.width, height: box.height };
}

/** The whole screen: a release on it, outside everything before it in the list, closes the open list (B8-SCR-087). */
const WHOLE_SCREEN: TargetRect = { x: 0, y: 0, width: 1280, height: 1024 };

/** The id of the target that covers the view's rectangle (B8-L12-026). */
export const VIEW_COVER_ID: FocusTargetId = "twelveLead.cover";

/**
 * The part of the screen the view covers takes no touch (B8-L12-005, B8-L12-026): a disabled target
 * of the view's rectangle, which the knob does not visit. It stands after the targets of the view
 * and before those of the main screen, so a touch that hits no key, field or row stops here instead
 * of reaching a parameter window under the view. Its event is never raised, a disabled target takes
 * no touch.
 */
function coverTarget(): FocusTarget {
  return {
    id: VIEW_COVER_ID,
    rect: rectOf(VIEW_BOX),
    enabled: false,
    knob: false,
    select: { type: "notice.show" },
  };
}

/** What a target of the view may have besides its place and function. */
interface TargetOptions {
  /** A greyed key takes no touch and the knob skips it; `true` by default. */
  readonly enabled?: boolean;
  /** Whether the knob visits the target; `true` by default. */
  readonly knob?: boolean;
  /** The id that takes the focus when the target is pressed, when it is not its own. */
  readonly focusAs?: string;
}

function target(
  id: string,
  box: ScreenBox,
  input: TwelveLeadInputEvent["input"],
  options: TargetOptions = {},
): FocusTarget {
  return {
    id,
    rect: rectOf(box),
    enabled: options.enabled ?? true,
    knob: options.knob ?? true,
    ...(options.focusAs === undefined ? {} : { focusAs: options.focusAs }),
    select: { type: "twelveLead.input", input },
  };
}

/** The keys of the open state in the order of the column, greyed ones included (B8-L12-009, B8-SCR-075). */
function keyTargets(view: TwelveLeadScreenView): readonly FocusTarget[] {
  return view.keys.map((key) =>
    target(
      viewKeyFocusId(key.id),
      keyBoxOfSlot(key.slot),
      { kind: "key", key: key.id },
      { enabled: key.enabled },
    ),
  );
}

/** The rows of `Saved Reports` (B8-L12-023): the knob visits them before the keys. */
function rowTargets(view: TwelveLeadScreenView): readonly FocusTarget[] {
  return view.rows.map((_row, index) =>
    target(savedRowFocusId(index), savedRowBox(index), { kind: "row", row: index }),
  );
}

/** The fields of the settings panel: the list `Gender` and the spinner `Age` with its two triangles (B8-L12-024, B8-SCR-085). */
function fieldTargets(): readonly FocusTarget[] {
  const half = Math.floor(AGE_BOX.width / 2);
  const age = settingsFieldFocusId("age");
  return [
    target(settingsFieldFocusId("gender"), GENDER_BOX, { kind: "field", field: "gender" }),
    target(
      `${age}.down`,
      { ...AGE_BOX, width: half },
      { kind: "step", delta: -1 },
      { knob: false, focusAs: age },
    ),
    target(
      `${age}.up`,
      { ...AGE_BOX, left: AGE_BOX.left + half, width: AGE_BOX.width - half },
      { kind: "step", delta: 1 },
      { knob: false, focusAs: age },
    ),
    target(age, AGE_BOX, { kind: "field", field: "age" }),
  ];
}

/** The interactive targets of the view by state, in the order of the knob. */
function contentTargets(view: TwelveLeadScreenView): readonly FocusTarget[] {
  switch (view.phase) {
    case "settings":
      return [...fieldTargets(), ...keyTargets(view)];
    case "savedReports":
      return [...rowTargets(view), ...keyTargets(view)];
    case "realTime":
    case "analysing":
    case "report":
      return keyTargets(view);
  }
}

/**
 * The focus targets of the open view, in the order of the knob (B8-SCR-075, B8-SCR-082): the key
 * column top to bottom with the greyed keys skipped; `Saved Reports` has its rows first; the
 * settings panel its fields, then its keys; last the cover of the view's rectangle, which takes no
 * touch (B8-L12-026). The visible part of the main screen stays touchable below them.
 *
 * @param view - The open view.
 * @returns The targets of the view.
 */
export function twelveLeadTargets(view: TwelveLeadScreenView): readonly FocusTarget[] {
  return [...contentTargets(view), coverTarget()];
}

/**
 * The focus targets while the list `Gender` is open (B8-SCR-087): its rows, which leave the focus
 * on the field, the targets that stay live (the Home key) and, last, the whole screen, which closes
 * the list without a change.
 *
 * @param before - Targets that stay live and come before the catch-all (the Home key).
 * @returns The targets.
 */
export function twelveLeadListTargets(before: readonly FocusTarget[]): readonly FocusTarget[] {
  const area = listBox(GENDER_BOX, SEX_CHOICES.length);
  const focusAs = settingsFieldFocusId("gender");
  const rows = SEX_CHOICES.map((_sex, row) =>
    target(
      `${focusAs}.row.${String(row)}`,
      {
        left: area.left,
        top: area.top + row * LIST_ROW_HEIGHT,
        width: area.width,
        height: LIST_ROW_HEIGHT,
      },
      { kind: "listRow", row },
      { knob: false, focusAs },
    ),
  );
  return [
    ...rows,
    ...before,
    {
      ...target(
        `${focusAs}.outside`,
        { left: 0, top: 0, width: 1, height: 1 },
        { kind: "listDismiss" },
        {
          knob: false,
          focusAs,
        },
      ),
      rect: WHOLE_SCREEN,
    },
  ];
}
