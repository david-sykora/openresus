import { Show } from "solid-js";

import type { TranslationKey, Translator } from "@openresus/i18n";

import { entryOf } from "../lookup.js";
import { PROGRESS_STEPS } from "../machine/index.js";
import { plainText } from "../plain-text.js";
import { AutoAnalyseLabel, EnergyBox, ImpedanceBoxes, SyncBoxes } from "./PanelBoxes.js";
import { PanelCounters } from "./PanelCounters.js";
import { ChargeBar, Pie, ProgressBar } from "./PanelGraphics.js";
import { ScreenText } from "./ScreenText.js";
import { SCREEN_THEME, THERAPY_THEME } from "./theme.js";
import {
  METRONOME_LINE_TOP,
  METRONOME_LINE_X,
  TITLE_LINE_1_TOP,
  TITLE_LINE_2_TOP,
  TITLE_X,
} from "./therapy-layout.js";
import { baselineOf } from "./typography.js";

import type { TherapyDisplay } from "../machine/index.js";
import type { PanelColours } from "./PanelBoxes.js";
import type { PaletteName } from "./theme.js";
import type { Component } from "solid-js";

/** Props of {@link TherapyPanel}. */
export interface TherapyPanelProps {
  readonly display: TherapyDisplay;
  readonly palette: PaletteName;
  readonly i18n: Translator;
}

/**
 * The metronome line: `Metronome: <mode>` while the metronome is on, also in a pause, else
 * `Metronome: off` (C3-MAN-007); `Metronome: preShock CPR` during the preShock CPR (C3-AED-013).
 */
function metronomeLineText(i18n: Translator, display: TherapyDisplay): string {
  if (display.preShockLine) {
    return plainText(i18n, "device.monitorC3.msg.metronomePreShock");
  }
  const modeKey: TranslationKey | undefined = display.metronomeModeKey;
  return modeKey === undefined
    ? plainText(i18n, "device.monitorC3.msg.metronomeOff")
    : i18n.t("device.monitorC3.msg.metronomeMode", { mode: plainText(i18n, modeKey) });
}

/** The colours of the panel by palette (C3-AED-025). */
function coloursOf(palette: PaletteName): PanelColours {
  const screen = entryOf(SCREEN_THEME, palette);
  return {
    fill: screen.defibFill,
    text: screen.defibText,
    highlight: entryOf(THERAPY_THEME, palette).highlight,
  };
}

/** Props of the parts of the panel that need the display and the colours. */
interface PanelPartProps {
  readonly display: TherapyDisplay;
  readonly colours: PanelColours;
  readonly i18n: Translator;
}

/** The title: `Defibrillator`, `Manual` or `AED` with the label `Auto Analyse`, and the metronome line (C3-AED-012, C3-AED-013, C3-MAN-006). */
const PanelTitle: Component<PanelPartProps> = (props) => (
  <>
    <ScreenText
      textClass="panelTitle"
      x={TITLE_X}
      y={baselineOf(TITLE_LINE_1_TOP, "panelTitle")}
      fill={props.colours.text}
    >
      {plainText(props.i18n, "device.monitorC3.msg.labelDefibrillator")}
    </ScreenText>
    <ScreenText
      textClass="panelTitle"
      x={TITLE_X}
      y={baselineOf(TITLE_LINE_2_TOP, "panelTitle")}
      fill={props.colours.text}
    >
      {plainText(
        props.i18n,
        props.display.variant === "aed"
          ? "device.monitorC3.msg.labelAed"
          : "device.monitorC3.msg.labelManual",
      )}
    </ScreenText>
    <Show when={props.display.autoAnalyse}>
      <AutoAnalyseLabel colours={props.colours} i18n={props.i18n} />
    </Show>
    <ScreenText
      textClass="label"
      x={METRONOME_LINE_X}
      y={baselineOf(METRONOME_LINE_TOP, "label")}
      fill={props.colours.text}
    >
      {metronomeLineText(props.i18n, props.display)}
    </ScreenText>
  </>
);

/** The boxes under the metronome line: the sync boxes in manual mode, the analysis progress bar in AED mode (C3-MAN-008, C3-AED-019). */
const PanelIndicators: Component<PanelPartProps> = (props) => (
  <>
    <Show when={props.display.sync}>
      {(sync) => <SyncBoxes sync={sync()} colours={props.colours} i18n={props.i18n} />}
    </Show>
    <Show when={props.display.progressSteps !== undefined}>
      <ProgressBar
        steps={props.display.progressSteps ?? 0}
        of={PROGRESS_STEPS}
        colours={props.colours}
      />
    </Show>
  </>
);

/**
 * The therapy panel, manual and AED variant (C3-MAN-005 to C3-MAN-014, C3-AED-011 to C3-AED-020):
 * the title with the label `Auto Analyse` in AED mode, the metronome line, the sync boxes in manual
 * mode or the analysis progress bar in AED mode, the energy box, the impedance boxes, the charge
 * bar, the pie chart and the counter column, in the colours of the palette (C3-AED-025). It draws
 * what the machine gives it and decides nothing (UI-41). The panel fill, the separator, the
 * instruction line and the softkey row are drawn by their own components.
 */
export const TherapyPanel: Component<TherapyPanelProps> = (props) => {
  const colours = (): PanelColours => coloursOf(props.palette);
  return (
    <g data-testid="therapy-panel">
      <PanelTitle display={props.display} colours={colours()} i18n={props.i18n} />
      <PanelIndicators display={props.display} colours={colours()} i18n={props.i18n} />
      <EnergyBox
        energyJ={props.display.energyJ}
        highlighted={props.display.energyHighlighted}
        colours={colours()}
        i18n={props.i18n}
      />
      <ImpedanceBoxes impedance={props.display.impedance} colours={colours()} i18n={props.i18n} />
      <ChargeBar fraction={props.display.chargeFraction} colours={colours()} />
      <Show when={props.display.pie}>{(pie) => <Pie pie={pie()} colours={colours()} />}</Show>
      <PanelCounters
        modeClockS={props.display.modeClockS}
        shockCount={props.display.shockCount}
        cprS={props.display.cprS}
        colour={colours().text}
      />
    </g>
  );
};
