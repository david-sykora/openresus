import { For, Show } from "solid-js";

import { MENU_PANEL } from "../panel-layout.js";
import { ScreenText } from "../ScreenText.js";
import { THERAPY_COLOURS } from "../theme.js";
import {
  CHARGE_BAR,
  ENERGY_BOX,
  SHOCK_COUNTER,
  THERAPY_LINES,
  THERAPY_PANEL,
} from "../therapy-layout.js";
import { ChargeBar } from "./ChargeBar.js";
import { MenuPanel } from "./MenuPanel.js";
import { ShockSymbolBox } from "./ShockSymbolBox.js";
import { CablePicture, ElectrodesPicture } from "./TherapyPictures.js";

import type { Component } from "solid-js";

/** Which therapy mode the panel belongs to: it decides the body and the text colour (L15-SCR-128). */
export type TherapyMode = "aed" | "manual";

/** The running value and fill of a charge bar. */
export interface TherapyChargeBar {
  /** The share of the bar that is filled, 0 to 1. */
  readonly fraction: number;
  /** The text at the right of the bar, for example `120J`. */
  readonly label: string;
}

/** The value box of the energy dialog (L15-MAN-004). */
export interface TherapyEnergyBox {
  /** The value with its unit, for example `200 J`. */
  readonly value: string;
}

/** The shock symbol box of the charged panel. */
export interface TherapyShockBox {
  /** The down triangle is shown at this instant. */
  readonly triangleOn: boolean;
}

/** The picture of a connect panel. */
export interface TherapyPicture {
  readonly kind: "electrodes" | "cable";
  /** The flashing parts (pads, arrow) are on (OQ-133). */
  readonly flashOn: boolean;
}

/** Props of {@link TherapyPanel}. */
export interface TherapyPanelProps {
  /** Title text, for example `Manual Mode`. */
  readonly title: string;
  readonly mode: TherapyMode;
  /** The number of delivered shocks; the counter is shown from 1 (L15-MAN-023). */
  readonly shockCount: number;
  /** The centred `panelLine` lines, top to bottom. */
  readonly lines?: readonly string[];
  /** Baseline of the first line; the next ones follow with the 30 px pitch. */
  readonly firstBaseline?: number;
  /** A large timer under the lines (CPR panels), 68 px bold. */
  readonly timer?: string;
  readonly chargeBar?: TherapyChargeBar;
  readonly energyBox?: TherapyEnergyBox;
  readonly shockBox?: TherapyShockBox;
  /** The bottom line, for example `To cancel, push Speed Dial`. */
  readonly bottom?: string;
  /** Baseline of the bottom line; the charged panel's unless the panel gives its own. */
  readonly bottomBaseline?: number;
  /** A picture field under the text line, and whether its flashing parts are on. */
  readonly picture?: TherapyPicture;
}

/** Props of {@link ShockCounter}. */
interface ShockCounterProps {
  readonly count: number;
}

/** The shock counter at the right end of the title: a yellow bolt and the number (L15-MAN-023). */
const ShockCounter: Component<ShockCounterProps> = (props) => (
  <g data-testid="shock-counter">
    <polygon
      transform={`translate(${String(SHOCK_COUNTER.boltX)} ${String(SHOCK_COUNTER.boltY)})`}
      points={SHOCK_COUNTER.boltPoints}
      fill={THERAPY_COLOURS.counter}
    />
    <ScreenText
      textClass="menuTitle"
      x={SHOCK_COUNTER.numberRight}
      y={SHOCK_COUNTER.numberBaseline}
      anchor="end"
      fill={THERAPY_COLOURS.counter}
    >
      {String(props.count)}
    </ScreenText>
  </g>
);

/** Props of {@link EnergyBox}. */
interface EnergyBoxProps {
  readonly value: string;
}

/** The white box of the energy dialog holding the value on the blue highlight (L15-MAN-004). */
const EnergyBox: Component<EnergyBoxProps> = (props) => {
  const left = (MENU_PANEL.width - ENERGY_BOX.width) / 2;
  const highlightWidth = Math.round(ENERGY_BOX.width * ENERGY_BOX.highlightShare);
  return (
    <g data-testid="energy-box">
      <rect
        x={left}
        y={ENERGY_BOX.top}
        width={ENERGY_BOX.width}
        height={ENERGY_BOX.height}
        fill={THERAPY_COLOURS.energyBox}
      />
      <rect
        data-testid="energy-highlight"
        x={(MENU_PANEL.width - highlightWidth) / 2}
        y={ENERGY_BOX.top + ENERGY_BOX.inset}
        width={highlightWidth}
        height={ENERGY_BOX.height - 2 * ENERGY_BOX.inset}
        fill={THERAPY_COLOURS.energyHighlight}
      />
      <ScreenText
        textClass="energyValue"
        x={MENU_PANEL.width / 2}
        y={ENERGY_BOX.top + ENERGY_BOX.baseline}
        anchor="middle"
        fill={THERAPY_COLOURS.energyText}
      >
        {props.value}
      </ScreenText>
    </g>
  );
};

/** Props of {@link PanelParts}. */
interface PanelPartsProps {
  readonly panel: TherapyPanelProps;
  readonly text: string;
}

/** The parts under the text lines: timer, charge bar, energy box, shock box, picture and bottom line. */
const PanelParts: Component<PanelPartsProps> = (props) => (
  <>
    <Show when={props.panel.timer}>
      {(timer) => (
        <ScreenText
          textClass="panelTimer"
          x={MENU_PANEL.width / 2}
          y={THERAPY_LINES.timer}
          anchor="middle"
          fill={props.text}
        >
          {timer()}
        </ScreenText>
      )}
    </Show>
    <Show when={props.panel.chargeBar}>
      {(bar) => (
        <>
          <ChargeBar fraction={bar().fraction} />
          <ScreenText
            textClass="panelLine"
            x={CHARGE_BAR.labelX}
            y={CHARGE_BAR.labelBaseline}
            fill={props.text}
          >
            {bar().label}
          </ScreenText>
        </>
      )}
    </Show>
    <Show when={props.panel.energyBox}>{(box) => <EnergyBox value={box().value} />}</Show>
    <Show when={props.panel.shockBox}>
      {(box) => <ShockSymbolBox triangleOn={box().triangleOn} />}
    </Show>
    <Show when={props.panel.picture}>
      {(picture) => (
        <Show
          when={picture().kind === "electrodes"}
          fallback={<CablePicture flashOn={picture().flashOn} />}
        >
          <ElectrodesPicture flashOn={picture().flashOn} />
        </Show>
      )}
    </Show>
    <Show when={props.panel.bottom}>
      {(bottom) => (
        <ScreenText
          textClass="panelLine"
          x={MENU_PANEL.width / 2}
          y={props.panel.bottomBaseline ?? THERAPY_LINES.bottom}
          anchor="middle"
          fill={props.text}
        >
          {bottom()}
        </ScreenText>
      )}
    </Show>
  </>
);

/**
 * A therapy panel (L15-SCR-128): the menu frame and title, the dark body of the AED Mode or
 * the light body of the Manual Mode with centred lines, and the variants a panel can have: a
 * picture field, a large timer, the charge bar with its value, the energy value box, the shock
 * symbol box and a bottom line. The shock counter sits at the right end of the title.
 */
export const TherapyPanel: Component<TherapyPanelProps> = (props) => {
  const body = (): string =>
    props.mode === "aed" ? THERAPY_COLOURS.aedBody : THERAPY_COLOURS.manualBody;
  const text = (): string =>
    props.mode === "aed" ? THERAPY_COLOURS.aedText : THERAPY_COLOURS.manualText;
  return (
    <MenuPanel title={props.title} body={body()} height={THERAPY_PANEL.height}>
      <Show when={props.shockCount > 0}>
        <ShockCounter count={props.shockCount} />
      </Show>
      <For each={props.lines ?? []}>
        {(line, index) => (
          <ScreenText
            textClass="panelLine"
            x={MENU_PANEL.width / 2}
            y={(props.firstBaseline ?? THERAPY_LINES.prompt) + index() * THERAPY_LINES.pitch}
            anchor="middle"
            fill={text()}
          >
            {line}
          </ScreenText>
        )}
      </For>
      <PanelParts panel={props} text={text()} />
    </MenuPanel>
  );
};
