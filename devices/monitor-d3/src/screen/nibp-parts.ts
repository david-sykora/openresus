import { entryOf } from "../lookup.js";
import { NIBP_NO_RESULT_TIME, resultTimeText } from "../nibp/nibp-format.js";
import {
  BLOCK_LABEL_CAP_OFFSET,
  NO_VALUE_LEAD_PX,
  VALUE_X_OFFSET,
  valueCentreOf,
} from "./block-layout.js";
import { NIBP_PREVIOUS_BASELINE_OFFSET, cuffPartsOf } from "./nibp-measuring.js";
import { VALUE_SLASH_EM, VALUE_SPACE_EM, digitsWidthOf, timeWidthOf } from "./nibp-metrics.js";
import { NO_NIBP_HIDE, NO_NIBP_PARTS, nibpText } from "./nibp-part-types.js";
import { noValueBarsOf } from "./no-value-bars.js";
import { TYPE_CLASSES, baselineOf, drawnEmOf } from "./typography.js";

import type { NibpView } from "../nibp/nibp-view.js";
import type { Box } from "./layout.js";
import type {
  NibpBar,
  NibpHide,
  NibpLabels,
  NibpPartText,
  NibpPartsView,
  NibpTone,
} from "./nibp-part-types.js";
import type { TypeClass } from "./typography.js";

export { NO_NIBP_HIDE } from "./nibp-part-types.js";
export type {
  NibpBar,
  NibpHide,
  NibpLabels,
  NibpPartText,
  NibpPartsView,
  NibpTone,
} from "./nibp-part-types.js";

/**
 * The parts of `nibpBlock` (D3-NBP-001 to D3-NBP-005, D3-SCR-125, OQ-2436): the mode text,
 * `<sys> /<dia>`, `(<mean>)` or its placeholder bar, the time of the last result, the prompt and,
 * while a measurement runs, the previous pair in `nibpDim`, `Cuff` and the live pressure
 * (`nibp-measuring.ts`). The positions are the measured ones of D3-SCR-125; the widest values
 * (`280 /250`, `(260)`, `Cuff 280`) are checked in `nibp-block.test.tsx`.
 */

/** The mode text is centred on the block's centre x: block left + 132 (the block is 265 px wide). */
export const NIBP_MODE_CENTRE_X_OFFSET = 132;

/** `<sys> /<dia>` is `valueM` left-aligned at block left + 44 (D3-SCR-041), its digits centred 11 px above the centre of the value area. */
export const NIBP_VALUE_SHIFT_PX = 11;

/** The mean is `valueXS` right-aligned at block right - 17 (x 782) with its baseline 12 px above the lower edge of the block (y 413). */
export const NIBP_MEAN_RIGHT_INSET = 17;
export const NIBP_MEAN_BASELINE_FROM_BOTTOM = 12;

/** The mean placeholder: one bar 30 x 4 px at x 740..769, y 402..405 (block left + 205, block top + 72). */
export const NIBP_MEAN_BAR_X_OFFSET = 205;
export const NIBP_MEAN_BAR_Y_OFFSET = 72;
export const NIBP_MEAN_BAR_WIDTH = 30;
export const NIBP_MEAN_BAR_HEIGHT = 4;

/** The time is `topLabel` at block left + 7 with its cap top at block top + 78 (y 408). */
export const NIBP_TIME_X_OFFSET = 7;
export const NIBP_TIME_CAP_OFFSET = 78;

/** The prompt is `blockLabel` on the cap line of the time, 6 px right of it, fitted to end at x 733. */
export const NIBP_PROMPT_GAP_PX = 6;
export const NIBP_PROMPT_END_X = 733;

/** The digits of the systolic and the diastolic position in the no-value look (D3-NBP-002). */
export const NIBP_VALUE_BARS_DIGITS = 3;

/** How the pair `<sys> /<dia>` looks: the result (`valueM`) or the previous values while measuring (`valueS`, dim). */
interface PairLook {
  readonly typeClass: TypeClass;
  readonly centre: number;
  readonly tone: NibpTone;
}

function pairLookOf(box: Box, measuring: boolean): PairLook {
  if (measuring) {
    const typeClass: TypeClass = "valueS";
    const baseline = box.top + NIBP_PREVIOUS_BASELINE_OFFSET;
    return {
      typeClass,
      centre: baseline - entryOf(TYPE_CLASSES, typeClass).heightPx / 2,
      tone: "dim",
    };
  }
  return {
    typeClass: "valueM",
    centre: valueCentreOf(box, "nibpBlock") - NIBP_VALUE_SHIFT_PX,
    tone: "main",
  };
}

/**
 * The bars of one position from `left`, shrunk only if they would pass the three digits of the
 * class from `digitLeft` (D3-SCR-042, D3-SCR-125).
 */
function barsOf(
  position: NibpBar["position"],
  left: number,
  digitLeft: number,
  look: PairLook,
): readonly NibpBar[] {
  const right = digitLeft + digitsWidthOf(NIBP_VALUE_BARS_DIGITS, look.typeClass) - 1;
  return noValueBarsOf(left, look.centre, look.typeClass, right).map((bar) => ({
    ...bar,
    position,
    tone: look.tone,
  }));
}

/** `<sys> /<dia>` or the no-value look of both positions: the systolic bars from block left + 40, the diastolic bars from the diastolic digit place (D3-NBP-001, D3-NBP-002, D3-SCR-041, D3-SCR-042). */
function sysDiaOf(box: Box, view: NibpView, measuring: boolean): NibpPartsView {
  const look = pairLookOf(box, measuring);
  const baseline = look.centre + entryOf(TYPE_CLASSES, look.typeClass).heightPx / 2;
  const left = box.left + VALUE_X_OFFSET;
  const { shown } = view;
  if (shown !== undefined) {
    const content = `${String(shown.systolic)} /${String(shown.diastolic)}`;
    return {
      ...NO_NIBP_PARTS,
      texts: [nibpText("nibp-sysdia", content, left, baseline, look.typeClass, "start", look.tone)],
    };
  }
  const em = drawnEmOf(look.typeClass);
  const slashX = left + digitsWidthOf(NIBP_VALUE_BARS_DIGITS, look.typeClass) + VALUE_SPACE_EM * em;
  const diastolicLeft = slashX + VALUE_SLASH_EM * em;
  return {
    texts: [nibpText("nibp-slash", "/", slashX, baseline, look.typeClass, "start", look.tone)],
    bars: [
      ...barsOf("systolic", left - NO_VALUE_LEAD_PX, left, look),
      ...barsOf("diastolic", diastolicLeft, diastolicLeft, look),
    ],
  };
}

/**
 * `(<mean>)` at the right of the bottom line, or the one placeholder bar in every state without a
 * mean (D3-NBP-001, D3-NBP-002, D3-SCR-125).
 */
function meanOf(box: Box, view: NibpView): NibpPartsView {
  if (view.shown !== undefined) {
    return {
      ...NO_NIBP_PARTS,
      texts: [
        nibpText(
          "nibp-mean",
          `(${String(view.shown.mean)})`,
          box.right - NIBP_MEAN_RIGHT_INSET,
          box.bottom + 1 - NIBP_MEAN_BASELINE_FROM_BOTTOM,
          "valueXS",
          "end",
        ),
      ],
    };
  }
  return {
    ...NO_NIBP_PARTS,
    bars: [
      {
        x: box.left + NIBP_MEAN_BAR_X_OFFSET,
        y: box.top + NIBP_MEAN_BAR_Y_OFFSET,
        width: NIBP_MEAN_BAR_WIDTH,
        height: NIBP_MEAN_BAR_HEIGHT,
        position: "mean",
        tone: "main",
      },
    ],
  };
}

/** Whether the prompt shows: no result since switch-on and no `Cuff` (D3-NBP-002). */
function promptShownOf(view: NibpView): boolean {
  return view.prompt && view.cuffMmHg === undefined;
}

/** The time of the last result and the prompt on the same cap line (D3-NBP-001, D3-NBP-002, D3-SCR-125). */
function timeOf(box: Box, view: NibpView, labels: NibpLabels): NibpPartsView {
  const left = box.left + NIBP_TIME_X_OFFSET;
  const content =
    view.resultEpochMs === undefined ? NIBP_NO_RESULT_TIME : resultTimeText(view.resultEpochMs);
  const capTop = box.top + NIBP_TIME_CAP_OFFSET;
  const time = nibpText("nibp-time", content, left, baselineOf(capTop, "topLabel"), "topLabel");
  const promptX = left + timeWidthOf() + NIBP_PROMPT_GAP_PX;
  const prompt: NibpPartText = {
    ...nibpText(
      "nibp-prompt",
      labels.prompt,
      promptX,
      baselineOf(capTop, "blockLabel"),
      "blockLabel",
    ),
    fitWidth: NIBP_PROMPT_END_X - promptX,
  };
  return { ...NO_NIBP_PARTS, texts: promptShownOf(view) ? [time, prompt] : [time] };
}

/**
 * The parts of `nibpBlock` for a view of the measurement: the mode text on the label line, the values
 * or their no-value look, the time, the prompt before the first result while no measurement runs, and
 * `Cuff` with the live pressure in place of the mean while one runs.
 *
 * @param view - What the block shows of the measurement at the time.
 * @param box - The block.
 * @param labels - The texts in the screen language.
 * @param hide - The parts the not drawn phase of a flashing numeric hides (D3-ALM-105); none by default.
 * @returns The texts and the bars.
 */
export function nibpPartsOf(
  view: NibpView,
  box: Box,
  labels: NibpLabels,
  hide: NibpHide = NO_NIBP_HIDE,
): NibpPartsView {
  const measuring = view.cuffMmHg !== undefined;
  const mode = nibpText(
    "nibp-mode",
    labels.mode,
    box.left + NIBP_MODE_CENTRE_X_OFFSET,
    baselineOf(box.top + BLOCK_LABEL_CAP_OFFSET, "blockLabel"),
    "blockLabel",
    "middle",
  );
  const parts: readonly NibpPartsView[] = [
    { ...NO_NIBP_PARTS, texts: [mode] },
    sysDiaOf(box, view, measuring),
    view.cuffMmHg === undefined ? meanOf(box, view) : cuffPartsOf(box, view.cuffMmHg, labels),
    timeOf(box, view, labels),
  ];
  return {
    texts: parts.flatMap((part) => part.texts).flatMap((part) => visiblePartOf(part, view, hide)),
    bars: parts.flatMap((part) => part.bars),
  };
}

/**
 * A text of the result in the not drawn phase of its flashing numeric (D3-ALM-105): the pair
 * `<sys> /<dia>` keeps the position of the part that stays (the digits are tabular), the mean goes.
 */
function visiblePartOf(
  part: NibpPartText,
  view: NibpView,
  hide: NibpHide,
): readonly NibpPartText[] {
  const { shown } = view;
  if (part.id === "nibp-mean") {
    return hide.mean ? [] : [part];
  }
  if (part.id !== "nibp-sysdia" || shown === undefined || (!hide.sys && !hide.dia)) {
    return [part];
  }
  if (hide.sys && hide.dia) {
    return [];
  }
  const sys = String(shown.systolic);
  return hide.sys
    ? [
        {
          ...part,
          text: ` /${String(shown.diastolic)}`,
          x: part.x + digitsWidthOf(sys.length, part.typeClass),
        },
      ]
    : [{ ...part, text: `${sys} /` }];
}
