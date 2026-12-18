import { For, Show } from "solid-js";

import type { Translator, TranslationKey } from "@openresus/i18n";

import { entryOf } from "../lookup.js";
import { plainText } from "../plain-text.js";
import { ScreenText } from "./ScreenText.js";
import {
  AUTO_ANALYSE_BOX,
  ENERGY_BOX,
  ENERGY_DIGITS_RIGHT_X,
  ENERGY_UNIT_RIGHT_X,
  IMPEDANCE_BOX_HIGH,
  IMPEDANCE_BOX_LOW,
  IMPEDANCE_BOX_OK,
  IMPEDANCE_CAPTION_CENTRE_X,
  IMPEDANCE_CAPTION_TOP,
  SYNC_BOX_ASYNC,
  SYNC_BOX_SYNC,
  SYNC_CAPTION_CENTRE_X,
  SYNC_CAPTION_TOP,
} from "./therapy-layout.js";
import { TEXT_STYLES, baselineOf } from "./typography.js";

import type { ImpedanceClass, SyncIndicatorDisplay } from "../machine/index.js";
import type { PixelRect } from "./geometry.js";
import type { TextClassId } from "./typography.js";
import type { Component } from "solid-js";

/** The colours of the panel: its fill and text, and the fill of a highlighted box (C3-AED-025). */
export interface PanelColours {
  readonly fill: string;
  readonly text: string;
  readonly highlight: string;
}

/** Props of {@link LabelledBox}. */
interface LabelledBoxProps {
  readonly rect: PixelRect;
  readonly text: string;
  readonly textClass: Extract<TextClassId, "label" | "panelCaps">;
  readonly filled: boolean;
  readonly colours: PanelColours;
  readonly testId: string;
}

/**
 * A box with centred capitals: outlined in the text colour, or filled in the highlight colour with
 * its text in the panel colour (C3-AED-015, C3-MAN-008).
 */
const LabelledBox: Component<LabelledBoxProps> = (props) => {
  const capTop = (): number =>
    props.rect.y +
    Math.floor((props.rect.height - entryOf(TEXT_STYLES, props.textClass).heightPx) / 2);
  return (
    <g data-testid={props.testId} data-filled={String(props.filled)}>
      <rect
        x={props.rect.x + 0.5}
        y={props.rect.y + 0.5}
        width={props.rect.width - 1}
        height={props.rect.height - 1}
        fill={props.filled ? props.colours.highlight : "none"}
        stroke={props.filled ? props.colours.highlight : props.colours.text}
        stroke-width={1}
      />
      <ScreenText
        textClass={props.textClass}
        anchor="middle"
        x={props.rect.x + props.rect.width / 2}
        y={baselineOf(capTop(), props.textClass)}
        fill={props.filled ? props.colours.fill : props.colours.text}
      >
        {props.text}
      </ScreenText>
    </g>
  );
};

/** Props of {@link EnergyBox}. */
export interface EnergyBoxProps {
  readonly energyJ: number;
  readonly highlighted: boolean;
  readonly colours: PanelColours;
  readonly i18n: Translator;
}

/**
 * The energy box: the energy in large digits, right-aligned, and a smaller `J`; highlighted
 * (filled, digits in the panel colour) while the jog dial is assigned to the energy, otherwise
 * outlined in the text colour (C3-AED-014, C3-MAN-009).
 */
export const EnergyBox: Component<EnergyBoxProps> = (props) => {
  const capTop = (): number =>
    ENERGY_BOX.y +
    Math.floor((ENERGY_BOX.height - entryOf(TEXT_STYLES, "panelEnergy").heightPx) / 2);
  const baseline = (): number => baselineOf(capTop(), "panelEnergy");
  const colour = (): string => (props.highlighted ? props.colours.fill : props.colours.text);
  return (
    <g data-testid="energy-box" data-highlighted={String(props.highlighted)}>
      <rect
        x={ENERGY_BOX.x + 0.5}
        y={ENERGY_BOX.y + 0.5}
        width={ENERGY_BOX.width - 1}
        height={ENERGY_BOX.height - 1}
        fill={props.highlighted ? props.colours.highlight : "none"}
        stroke={props.highlighted ? props.colours.highlight : props.colours.text}
        stroke-width={1}
      />
      <ScreenText
        textClass="panelEnergy"
        anchor="end"
        x={ENERGY_DIGITS_RIGHT_X}
        y={baseline()}
        fill={colour()}
      >
        {String(props.energyJ)}
      </ScreenText>
      <ScreenText
        textClass="panelEnergyUnit"
        anchor="end"
        x={ENERGY_UNIT_RIGHT_X}
        y={baseline()}
        fill={colour()}
      >
        {plainText(props.i18n, "device.monitorC3.unit.joule")}
      </ScreenText>
    </g>
  );
};

/** One impedance box. */
interface ImpedanceBox {
  readonly id: "low" | ImpedanceClass;
  readonly rect: PixelRect;
  readonly textKey: TranslationKey;
}

const IMPEDANCE_BOXES: readonly ImpedanceBox[] = [
  { id: "low", rect: IMPEDANCE_BOX_LOW, textKey: "device.monitorC3.msg.labelImpedanceLow" },
  { id: "ok", rect: IMPEDANCE_BOX_OK, textKey: "device.monitorC3.msg.labelImpedanceOk" },
  { id: "high", rect: IMPEDANCE_BOX_HIGH, textKey: "device.monitorC3.msg.labelImpedanceHigh" },
];

/** Props of {@link ImpedanceBoxes}. */
export interface ImpedanceBoxesProps {
  readonly impedance: ImpedanceClass;
  readonly colours: PanelColours;
  readonly i18n: Translator;
}

/**
 * The impedance indicator: the boxes `LOW`, `OK` and `HIGH` with the caption `Impedance`; the
 * current class is filled, the others are outlined (C3-AED-015, C3-MAN-010).
 */
export const ImpedanceBoxes: Component<ImpedanceBoxesProps> = (props) => (
  <g data-testid="impedance">
    <For each={IMPEDANCE_BOXES}>
      {(box) => (
        <LabelledBox
          rect={box.rect}
          text={plainText(props.i18n, box.textKey)}
          textClass="label"
          filled={props.impedance === box.id}
          colours={props.colours}
          testId={`impedance-${box.id}`}
        />
      )}
    </For>
    <ScreenText
      textClass="panelCaption"
      anchor="middle"
      x={IMPEDANCE_CAPTION_CENTRE_X}
      y={baselineOf(IMPEDANCE_CAPTION_TOP, "panelCaption")}
      fill={props.colours.text}
    >
      {plainText(props.i18n, "device.monitorC3.msg.labelImpedance")}
    </ScreenText>
  </g>
);

/** Props of {@link SyncBoxes}. */
export interface SyncBoxesProps {
  readonly sync: SyncIndicatorDisplay;
  readonly colours: PanelColours;
  readonly i18n: Translator;
}

/**
 * The sync indicator under the metronome line: `ASYNC` and `SYNC` boxes, one filled by how the
 * next shock would be released, and the caption `Auto Sync.` in Auto Sync mode (C3-MAN-008,
 * C3-SYN-006).
 */
export const SyncBoxes: Component<SyncBoxesProps> = (props) => (
  <g data-testid="sync-indicator">
    <LabelledBox
      rect={SYNC_BOX_ASYNC}
      text={plainText(props.i18n, "device.monitorC3.msg.syncBoxAsync")}
      textClass="panelCaps"
      filled={props.sync.filled === "async"}
      colours={props.colours}
      testId="sync-async"
    />
    <LabelledBox
      rect={SYNC_BOX_SYNC}
      text={plainText(props.i18n, "device.monitorC3.msg.syncBoxSync")}
      textClass="panelCaps"
      filled={props.sync.filled === "sync"}
      colours={props.colours}
      testId="sync-sync"
    />
    <Show when={props.sync.autoCaption}>
      <ScreenText
        textClass="panelCaption"
        anchor="middle"
        x={SYNC_CAPTION_CENTRE_X}
        y={baselineOf(SYNC_CAPTION_TOP, "panelCaption")}
        fill={props.colours.text}
      >
        {plainText(props.i18n, "device.monitorC3.msg.syncAuto")}
      </ScreenText>
    </Show>
  </g>
);

/** Props of {@link AutoAnalyseLabel}. */
export interface AutoAnalyseLabelProps {
  readonly colours: PanelColours;
  readonly i18n: Translator;
}

/**
 * The outlined label `Auto Analyse` after `AED` on the second title line: thin outline and regular
 * text in the text colour; it shows that Autostart is enabled (C3-AED-012, OQ-664).
 */
export const AutoAnalyseLabel: Component<AutoAnalyseLabelProps> = (props) => {
  const capTop = (): number =>
    AUTO_ANALYSE_BOX.y +
    Math.floor((AUTO_ANALYSE_BOX.height - entryOf(TEXT_STYLES, "text").heightPx) / 2);
  return (
    <g data-testid="auto-analyse">
      <rect
        x={AUTO_ANALYSE_BOX.x + 0.5}
        y={AUTO_ANALYSE_BOX.y + 0.5}
        width={AUTO_ANALYSE_BOX.width - 1}
        height={AUTO_ANALYSE_BOX.height - 1}
        fill="none"
        stroke={props.colours.text}
        stroke-width={1}
      />
      <ScreenText
        textClass="text"
        anchor="middle"
        x={AUTO_ANALYSE_BOX.x + AUTO_ANALYSE_BOX.width / 2}
        y={baselineOf(capTop(), "text")}
        fill={props.colours.text}
      >
        {plainText(props.i18n, "device.monitorC3.msg.labelAutoAnalyse")}
      </ScreenText>
    </g>
  );
};
