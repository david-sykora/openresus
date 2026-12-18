import { Show } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { entryOf } from "../../lookup.js";
import { plainText } from "../../plain-text.js";
import { ScreenText } from "../ScreenText.js";
import { SoftkeyLine } from "../SoftkeyLine.js";
import { SCREEN_THEME } from "../theme.js";
import { baselineOf } from "../typography.js";
import { ECG12_BAND, ECG12_BAND_TEXT } from "./ecg12-layout.js";

import type { Ecg12Display } from "../../machine/index.js";
import type { PaletteName, ScreenPalette } from "../theme.js";
import type { Component } from "solid-js";

/** Props of {@link Ecg12Band}. */
export interface Ecg12BandProps {
  readonly ecg12: Ecg12Display;
  readonly palette: PaletteName;
  readonly i18n: Translator;
}

/**
 * The band of the diagnostic ECG (C3-L12-014 to C3-L12-016): one solid block y 406..479 in
 * `softkeyFill` without the line at y 406 and the separator at y 455; band line 1 with the speed at
 * the left, the state text in bold centred on x 279 and the low pass at the right; band line 2 with
 * the softkey labels of the state, greyed ones in `softkeyTextGreyed`.
 */
export const Ecg12Band: Component<Ecg12BandProps> = (props) => {
  const theme = (): ScreenPalette => entryOf(SCREEN_THEME, props.palette);
  return (
    <g data-testid="ecg12-band">
      <rect
        x={ECG12_BAND.x}
        y={ECG12_BAND.y}
        width={ECG12_BAND.width}
        height={ECG12_BAND.height}
        fill={theme().softkeyFill}
      />
      <ScreenText
        textClass="text"
        x={ECG12_BAND_TEXT.leftX}
        y={baselineOf(ECG12_BAND_TEXT.sideCapTop, "text")}
        fill={theme().softkeyText}
      >
        {plainText(props.i18n, "device.monitorC3.msg.ecg12Speed")}
      </ScreenText>
      <Show when={props.ecg12.centreTextKey}>
        {(key) => (
          <ScreenText
            textClass="message"
            anchor="middle"
            x={ECG12_BAND_TEXT.centreX}
            y={baselineOf(ECG12_BAND_TEXT.centreCapTop, "message")}
            fill={theme().softkeyText}
          >
            {plainText(props.i18n, key())}
          </ScreenText>
        )}
      </Show>
      <ScreenText
        textClass="text"
        anchor="end"
        x={ECG12_BAND_TEXT.rightX}
        y={baselineOf(ECG12_BAND_TEXT.sideCapTop, "text")}
        fill={theme().softkeyText}
      >
        {props.i18n.t("device.monitorC3.msg.ecg12FilterBand", { n: props.ecg12.lowPassHz })}
      </ScreenText>
      <SoftkeyLine
        labels={props.ecg12.softkeys}
        mode="monitoring"
        palette={props.palette}
        i18n={props.i18n}
      />
    </g>
  );
};
