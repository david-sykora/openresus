import { For, Match, Show, Switch } from "solid-js";

import type { Translator } from "@openresus/i18n";
import type { MonitorC3Mode } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { BLANK_LABEL } from "../menus/softkey-label.js";
import { plainText } from "../plain-text.js";
import { SOFTKEY_LINE, SOFTKEY_SLOTS, slotCentre, slotSpan } from "./geometry.js";
import { PACER_THEME } from "./pacer-theme.js";
import { ScreenText } from "./ScreenText.js";
import { SoftkeyTab } from "./SoftkeyTab.js";
import { ARROW_SIZE, ArrowSymbol } from "./symbols/MenuSymbols.js";
import { SPEAKER_SIZE, SpeakerSymbol } from "./symbols/SpeakerSymbol.js";
import { textWidthPx } from "./text-metrics.js";
import { NIBP_THEME, SCREEN_THEME } from "./theme.js";
import { baselineOf } from "./typography.js";

import type { SoftkeyLabel, TextSoftkeyLabel } from "../menus/softkey-label.js";
import type { SoftkeySlot } from "../menus/softkey-menu.js";
import type { PacerPalette } from "./pacer-theme.js";
import type { NibpPalette, PaletteName, ScreenPalette } from "./theme.js";
import type { Component } from "solid-js";

/** Labels: capitals at y 462..472 (C3-SCR-042). */
const LABEL_CAP_TOP = 462;

/** The colours of the line. */
export interface LineColours {
  readonly fill: string;
  readonly text: string;
  /** Greyed labels have a colour of their own in monitoring mode only; the mode files define the others. */
  readonly greyed: string;
  /** The box and the text of an inverted label (`Auto` with the interval mode selected, C3-NBP-004). */
  readonly boxFill: string;
  readonly boxText: string;
  /** The box and the label of a tab of the pacer panel (C3-PAC-015). */
  readonly tabFill: string;
  readonly tabText: string;
}

/**
 * The fill and text of the line by mode (C3-SCR-043); greyed labels in monitoring mode
 * (C3-SCR-042).
 *
 * @param theme - The palette in force.
 * @param nibp - The palette of the NIBP user interface, which supplies the boxes of inverted labels and
 *   the greyed labels while the interface is open.
 * @param pacer - The colours of the pacer panel: plain and greyed labels and tabs (C3-PAC-015, C3-PAC-083).
 * @param mode - The device mode.
 * @param nibpOpen - The NIBP user interface is open (C3-NBP-031).
 * @returns The colours of the line.
 */
export function lineColoursOf(
  theme: ScreenPalette,
  nibp: NibpPalette,
  pacer: PacerPalette,
  mode: MonitorC3Mode,
  nibpOpen: boolean,
): LineColours {
  const box = {
    boxFill: nibp.boxFill,
    boxText: nibp.boxText,
    tabFill: pacer.tabFill,
    tabText: pacer.tabLabel,
  };
  switch (mode) {
    case "monitoring":
      return {
        fill: theme.softkeyFill,
        text: theme.softkeyText,
        greyed: nibpOpen ? nibp.greyed : theme.softkeyTextGreyed,
        ...box,
      };
    case "aed":
    case "manual":
      return { fill: theme.defibFill, text: theme.defibText, greyed: theme.defibText, ...box };
    case "pacer":
      return { fill: theme.pacerFill, text: pacer.label, greyed: pacer.labelGreyed, ...box };
  }
}

/** Props of {@link SymbolLabel}. */
interface SymbolLabelProps {
  readonly symbol: string;
  readonly centre: number;
  readonly colour: string;
}

/** A label that is a symbol: the arrows of the code entry are shapes, the digits are text (C3-PWR-082). */
const SymbolLabel: Component<SymbolLabelProps> = (props) => (
  <Switch
    fallback={
      <ScreenText
        textClass="text"
        anchor="middle"
        x={props.centre}
        y={baselineOf(LABEL_CAP_TOP, "text")}
        fill={props.colour}
      >
        {props.symbol}
      </ScreenText>
    }
  >
    <Match when={props.symbol === "➔" || props.symbol === "⬅"}>
      <ArrowSymbol
        direction={props.symbol === "➔" ? "right" : "left"}
        x={props.centre - ARROW_SIZE.width / 2}
        y={LABEL_CAP_TOP + 1}
        colour={props.colour}
      />
    </Match>
  </Switch>
);

/** Props of {@link Label}. */
interface LabelProps {
  readonly label: SoftkeyLabel;
  readonly slot: SoftkeySlot;
  readonly colours: LineColours;
  readonly i18n: Translator;
}

/** The box of an inverted label is inset by this much from its slot and from the line (OQ-765). */
const INVERTED_INSET_PX = 2;

/** The gap between a label and its speaker symbol, in px (C3-SCR-042; OQ-539). */
const SPEAKER_GAP_PX = 4;

/** Props of {@link InvertedBox}. */
interface InvertedBoxProps {
  readonly slot: SoftkeySlot;
  readonly fill: string;
}

/** The box behind an inverted label: its slot, inset from the slot and the line (C3-NBP-004, OQ-765). */
const InvertedBox: Component<InvertedBoxProps> = (props) => (
  <rect
    data-testid="softkey-box"
    x={slotSpan(props.slot).x + INVERTED_INSET_PX}
    y={SOFTKEY_LINE.y + INVERTED_INSET_PX}
    width={slotSpan(props.slot).width - 2 * INVERTED_INSET_PX}
    height={SOFTKEY_LINE.height - 2 * INVERTED_INSET_PX}
    fill={props.fill}
  />
);

/** Props of {@link TextLabel}. */
interface TextLabelProps extends LabelProps {
  readonly label: TextSoftkeyLabel;
}

/** The colour of the text of a label: greyed, on a tab, in an inverted box, or plain. */
function labelColourOf(label: TextSoftkeyLabel, colours: LineColours): string {
  if (label.greyed === true) {
    return colours.greyed;
  }
  if (label.tab === true) {
    return colours.tabText;
  }
  return label.inverted === true ? colours.boxText : colours.text;
}

/** A label with a catalogue text and, for `QRS/PT`, the speaker symbol after the text (C3-ECG-023). */
const TextLabel: Component<TextLabelProps> = (props) => {
  const inverted = (): boolean => props.label.inverted === true;
  const tab = (): boolean => props.label.tab === true;
  const colour = (): string => labelColourOf(props.label, props.colours);
  const content = (): string => plainText(props.i18n, props.label.textKey);
  /** The text and the symbol stand as one group centred in the slot. */
  const groupWidth = (): number =>
    textWidthPx(content()) +
    (props.label.speaker === undefined ? 0 : SPEAKER_GAP_PX + SPEAKER_SIZE.width);
  const left = (): number => slotCentre(props.slot) - groupWidth() / 2;
  return (
    <Show
      when={props.label.speaker}
      fallback={
        <>
          <Show when={inverted()}>
            <InvertedBox slot={props.slot} fill={props.colours.boxFill} />
          </Show>
          <Show when={tab()}>
            <SoftkeyTab slot={props.slot} content={content()} fill={props.colours.tabFill} />
          </Show>
          <ScreenText
            textClass="text"
            anchor="middle"
            x={slotCentre(props.slot)}
            y={baselineOf(LABEL_CAP_TOP, "text")}
            fill={colour()}
          >
            {content()}
          </ScreenText>
        </>
      }
    >
      {(level) => (
        <>
          <ScreenText
            textClass="text"
            x={left()}
            y={baselineOf(LABEL_CAP_TOP, "text")}
            fill={colour()}
          >
            {content()}
          </ScreenText>
          <SpeakerSymbol
            x={left() + textWidthPx(content()) + SPEAKER_GAP_PX}
            y={LABEL_CAP_TOP}
            colour={colour()}
            level={level()}
          />
        </>
      )}
    </Show>
  );
};

/** One label centred in its slot; a blank label draws nothing (C3-SCR-041, C3-CTL-031). */
const Label: Component<LabelProps> = (props) => (
  <Switch>
    <Match when={props.label.kind === "text" && props.label}>
      {(text) => <TextLabel {...props} label={text()} />}
    </Match>
    <Match when={props.label.kind === "symbol" && props.label}>
      {(symbol) => (
        <SymbolLabel
          symbol={symbol().symbol}
          centre={slotCentre(props.slot)}
          colour={props.colours.text}
        />
      )}
    </Match>
  </Switch>
);

/** Props of {@link SoftkeyLine}. */
export interface SoftkeyLineProps {
  /** The seven labels, slot 1 first (C3-SCR-040). */
  readonly labels: readonly SoftkeyLabel[];
  readonly mode: MonitorC3Mode;
  readonly palette: PaletteName;
  readonly i18n: Translator;
  /** Draw the labels; the progressive draw of the start-up shows the bare line first (C3-PWR-010). */
  readonly showLabels?: boolean;
  /** The NIBP user interface is open: its greyed labels have their own colour (C3-NBP-031). */
  readonly nibpOpen?: boolean;
}

/**
 * The softkey line y 456..479 (C3-SCR-040 to C3-SCR-043): seven equal slots with their labels
 * centred, regular, without separators; the fill and text colours follow the mode.
 */
export const SoftkeyLine: Component<SoftkeyLineProps> = (props) => {
  const colours = (): LineColours =>
    lineColoursOf(
      entryOf(SCREEN_THEME, props.palette),
      entryOf(NIBP_THEME, props.palette),
      entryOf(PACER_THEME, props.palette),
      props.mode,
      props.nibpOpen === true,
    );
  return (
    <g data-testid="softkey-line" data-mode={props.mode}>
      <rect
        x={SOFTKEY_LINE.x}
        y={SOFTKEY_LINE.y}
        width={SOFTKEY_LINE.width}
        height={SOFTKEY_LINE.height}
        fill={colours().fill}
      />
      <Show when={props.showLabels !== false}>
        <For each={SOFTKEY_SLOTS}>
          {(slot) => (
            <Label
              label={props.labels.at(slot - 1) ?? BLANK_LABEL}
              slot={slot}
              colours={colours()}
              i18n={props.i18n}
            />
          )}
        </For>
      </Show>
    </g>
  );
};
