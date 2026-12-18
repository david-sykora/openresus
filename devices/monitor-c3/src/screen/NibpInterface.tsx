import { For, Show } from "solid-js";

import type { Translator, TranslationKey } from "@openresus/i18n";

import { entryOf } from "../lookup.js";
import { countdownText, intervalText } from "../nibp/nibp-text.js";
import { plainText } from "../plain-text.js";
import { slotCentre } from "./geometry.js";
import {
  NIBP_AREA,
  NIBP_BOTTOM_BASELINE,
  NIBP_INDICATOR,
  NIBP_POINTER,
  NIBP_PX_PER_MMHG,
  NIBP_SCALE,
  NIBP_SCALE_LABEL_X,
  NIBP_SCALE_TICKS_MMHG,
  NIBP_TITLE,
  NIBP_UNIT,
  scaleY,
} from "./nibp-layout.js";
import { NibpLargeView, NibpTrendView } from "./NibpResultViews.js";
import { ScreenText } from "./ScreenText.js";
import { PointerSymbol } from "./symbols/NibpSymbols.js";
import { textWidthPx } from "./text-metrics.js";
import { NIBP_THEME } from "./theme.js";
import { TEXT_STYLES, baselineOf } from "./typography.js";

import type { NibpDisplay } from "../machine/index.js";
import type { NibpPatientMode } from "../nibp/nibp-model.js";
import type { NibpPalette, PaletteName } from "./theme.js";
import type { Component } from "solid-js";

/** Props of {@link NibpInterface}. */
export interface NibpInterfaceProps {
  readonly display: NibpDisplay;
  /** The pressure of the cuff bar in mmHg (C3-NBP-008). */
  readonly cuffMmHg: number;
  readonly palette: PaletteName;
  readonly i18n: Translator;
}

/** The text of each patient mode (the choices of the setup field `nibp.initialPatient`). */
const MODE_TEXTS: Readonly<Record<NibpPatientMode, TranslationKey>> = {
  adult: "device.monitorC3.setup.choice.patient.adult",
  child: "device.monitorC3.setup.choice.patient.child",
  neonate: "device.monitorC3.setup.choice.patient.neonate",
};

/** The gap between a boxed text and its box on each side, in px (OQ-765). */
const BOX_PADDING_PX = 7;
/** The ticks of the scale are drawn inside its outline, this long (OQ-759). */
const NIBP_TICK_LENGTH = 6;
/** The box of a boxed bottom-row text: capitals y 432..445 (C3-NBP-006, OQ-765). */
const BOX_TOP = 428;
const BOX_HEIGHT = 21;

/** Props of the parts that need the palette and the display. */
interface PartProps {
  readonly display: NibpDisplay;
  readonly theme: NibpPalette;
  readonly i18n: Translator;
}

/** The left part: `NIBP`, `mmHg` and the framed R-wave indicator while it is active (C3-NBP-002, C3-NBP-024). */
const LeftPart: Component<PartProps> = (props) => (
  <g data-testid="nibp-left">
    <ScreenText
      textClass="nibpTitle"
      x={NIBP_TITLE.x}
      y={NIBP_TITLE.baseline}
      fill={props.theme.text}
    >
      {plainText(props.i18n, "device.monitorC3.field.nibp")}
    </ScreenText>
    <ScreenText textClass="nibpUnit" x={NIBP_UNIT.x} y={NIBP_UNIT.baseline} fill={props.theme.text}>
      {plainText(props.i18n, "device.monitorC3.unit.mmHg")}
    </ScreenText>
    <Show when={props.display.rWave}>
      <g data-testid="nibp-indicator">
        <rect
          x={NIBP_INDICATOR.x + 0.5}
          y={NIBP_INDICATOR.y + 0.5}
          width={NIBP_INDICATOR.width - 1}
          height={NIBP_INDICATOR.height - 1}
          fill="none"
          stroke={props.theme.text}
          stroke-width="1"
        />
        <ScreenText
          textClass="nibpIndicator"
          anchor="middle"
          x={NIBP_INDICATOR.x + NIBP_INDICATOR.width / 2}
          y={baselineOf(NIBP_INDICATOR.y + 7, "nibpIndicator")}
          fill={props.theme.text}
        >
          {plainText(props.i18n, "device.monitorC3.nibp.rWave")}
        </ScreenText>
      </g>
    </Show>
  </g>
);

/** Props of {@link PressureScale}. */
interface PressureScaleProps {
  readonly theme: NibpPalette;
  readonly initialMmHg: number;
  readonly cuffMmHg: number;
}

/**
 * The vertical pressure scale with the cuff bar, filled from 0 upwards, the labels `300`, `200`,
 * `100`, `0` and the arrow at the height of the initial pressure (C3-NBP-002, C3-NBP-008).
 */
const PressureScale: Component<PressureScaleProps> = (props) => {
  const barHeight = (): number => Math.min(props.cuffMmHg, 300) * NIBP_PX_PER_MMHG;
  return (
    <g data-testid="nibp-scale">
      <rect
        x={NIBP_SCALE.x + 0.5}
        y={NIBP_SCALE.y + 0.5}
        width={NIBP_SCALE.width - 1}
        height={NIBP_SCALE.height - 1}
        fill="none"
        stroke={props.theme.scale}
        stroke-width="1"
      />
      <Show when={barHeight() > 0}>
        <rect
          data-testid="nibp-bar"
          data-mmhg={Math.round(props.cuffMmHg)}
          x={NIBP_SCALE.x + 1}
          y={NIBP_SCALE.y + NIBP_SCALE.height - 1 - barHeight()}
          width={NIBP_SCALE.width - 2}
          height={barHeight()}
          fill={props.theme.bar}
        />
      </Show>
      <For each={NIBP_SCALE_TICKS_MMHG}>
        {(mmHg) => (
          <>
            <line
              data-testid="nibp-tick"
              x1={NIBP_SCALE.x + NIBP_SCALE.width - NIBP_TICK_LENGTH}
              x2={NIBP_SCALE.x + NIBP_SCALE.width}
              y1={scaleY(mmHg) + 0.5}
              y2={scaleY(mmHg) + 0.5}
              stroke={props.theme.scale}
              stroke-width="1"
            />
            <ScreenText
              textClass="nibpScaleLabel"
              x={NIBP_SCALE_LABEL_X}
              y={scaleY(mmHg) + TEXT_STYLES.nibpScaleLabel.heightPx / 2}
              fill={props.theme.text}
            >
              {String(mmHg)}
            </ScreenText>
          </>
        )}
      </For>
      <PointerSymbol
        x={NIBP_POINTER.x}
        y={scaleY(props.initialMmHg)}
        width={NIBP_POINTER.width}
        height={NIBP_POINTER.height}
        colour={props.theme.text}
      />
    </g>
  );
};

/** Props of {@link BottomText}. */
interface BottomTextProps {
  readonly slot: 1 | 2 | 3 | 4;
  readonly text: string;
  readonly theme: NibpPalette;
  /** The text is boxed, as the initial pressure in edit (C3-NBP-006). */
  readonly boxed?: boolean;
}

/** A text of the bottom row, centred above its softkey (C3-NBP-002). */
const BottomText: Component<BottomTextProps> = (props) => (
  <>
    <Show when={props.boxed === true}>
      <rect
        data-testid="nibp-box"
        x={
          slotCentre(props.slot) -
          (textWidthPx(props.text, TEXT_STYLES.nibpLine.sizePx) + 2 * BOX_PADDING_PX) / 2
        }
        y={BOX_TOP}
        width={textWidthPx(props.text, TEXT_STYLES.nibpLine.sizePx) + 2 * BOX_PADDING_PX}
        height={BOX_HEIGHT}
        fill={props.theme.boxFill}
      />
    </Show>
    <ScreenText
      textClass="nibpLine"
      anchor="middle"
      x={slotCentre(props.slot)}
      y={NIBP_BOTTOM_BASELINE}
      fill={props.boxed === true ? props.theme.boxText : props.theme.text}
    >
      {props.text}
    </ScreenText>
  </>
);

/**
 * The bottom row: the patient mode above `Mode`, the initial pressure above `Initial` (boxed in
 * edit) and, in interval mode, the interval above `Interv.` and the countdown above `Auto`
 * (C3-NBP-002, C3-NBP-014).
 */
const BottomRow: Component<PartProps> = (props) => (
  <g data-testid="nibp-bottom">
    <BottomText
      slot={1}
      theme={props.theme}
      text={plainText(props.i18n, entryOf(MODE_TEXTS, props.display.patientMode))}
    />
    <BottomText
      slot={2}
      theme={props.theme}
      text={String(props.display.initialPressureMmHg)}
      boxed={props.display.editing}
    />
    <Show when={props.display.interval}>
      {(interval) => (
        <>
          <BottomText slot={3} theme={props.theme} text={intervalText(interval().minutes)} />
          <BottomText slot={4} theme={props.theme} text={countdownText(interval().countdownSec)} />
        </>
      )}
    </Show>
  </g>
);

/**
 * The NIBP user interface over curve fields 3 and 4 (C3-NBP-001): the left part, the pressure
 * scale with the live cuff bar, the large or the trend view of the results and the bottom row. It
 * draws the state of the machine and nothing else (UI-41).
 */
export const NibpInterface: Component<NibpInterfaceProps> = (props) => {
  const theme = (): NibpPalette => entryOf(NIBP_THEME, props.palette);
  return (
    <g data-testid="nibp-interface" data-view={props.display.ui}>
      <rect
        x={NIBP_AREA.x}
        y={NIBP_AREA.y}
        width={NIBP_AREA.width}
        height={NIBP_AREA.height}
        fill={theme().back}
      />
      <LeftPart display={props.display} theme={theme()} i18n={props.i18n} />
      <PressureScale
        theme={theme()}
        initialMmHg={props.display.initialPressureMmHg}
        cuffMmHg={props.cuffMmHg}
      />
      <Show
        when={props.display.ui === "trend"}
        fallback={
          <NibpLargeView
            shown={props.display.shown}
            lastEpochMs={props.display.lastEpochMs}
            results={props.display.results}
            colour={theme().text}
            i18n={props.i18n}
          />
        }
      >
        <NibpTrendView
          shown={props.display.shown}
          lastEpochMs={props.display.lastEpochMs}
          results={props.display.results}
          colour={theme().text}
          i18n={props.i18n}
        />
      </Show>
      <BottomRow display={props.display} theme={theme()} i18n={props.i18n} />
    </g>
  );
};
