import { For, Show } from "solid-js";

import type { TranslationKey, Translator } from "@openresus/i18n";

import { plainText } from "../plain-text.js";
import { SCREEN_HEIGHT, SCREEN_WIDTH } from "./geometry.js";
import { ScreenText } from "./ScreenText.js";
import { HourglassSymbol } from "./symbols/AlarmSymbols.js";
import { textWidthPx } from "./text-metrics.js";
import { FIXED_COLOURS } from "./theme.js";
import { TEXT_STYLES, baselineOf } from "./typography.js";

import type { Component } from "solid-js";

/**
 * The layout of the splash screen and the shutdown image. The specification names the elements and
 * their order but gives no positions: the wordmark stands in the middle of the screen followed by
 * the three module symbols, the status lines bottom left (OQ-530).
 */
const LAYOUT = {
  wordmarkCapTop: 211,
  /** The bold face is a little wider than the regular advances of the table. */
  boldWidthFactor: 1.07,
  symbolGap: 16,
  symbolRadius: 9,
  symbolPitch: 26,
  linesX: 12,
  firstLineCapTop: 410,
  linePitch: 20,
  hourglassGap: 8,
  hourglassSize: 14,
} as const;

/** The number of round module symbols after the wordmark: patient module, display module, defibrillator (C3-PWR-011). */
const MODULE_SYMBOLS = 3;

/** Props of {@link Wordmark}. */
interface WordmarkProps {
  readonly name: string;
  /** Draw the three module symbols after the name (splash screen only). */
  readonly withSymbols: boolean;
}

/** The neutral wordmark, centred, followed by the three round module symbols on the splash screen. */
const Wordmark: Component<WordmarkProps> = (props) => {
  const textWidth = (): number =>
    textWidthPx(props.name, TEXT_STYLES.wordmark.sizePx) * LAYOUT.boldWidthFactor;
  const symbolsWidth = (): number =>
    props.withSymbols ? LAYOUT.symbolGap + MODULE_SYMBOLS * LAYOUT.symbolPitch : 0;
  const left = (): number => (SCREEN_WIDTH - textWidth() - symbolsWidth()) / 2;
  return (
    <g data-testid="wordmark">
      <ScreenText
        textClass="wordmark"
        x={left()}
        y={baselineOf(LAYOUT.wordmarkCapTop, "wordmark")}
        fill={FIXED_COLOURS.wordmark}
      >
        {props.name}
      </ScreenText>
      <Show when={props.withSymbols}>
        <For each={[0, 1, 2]}>
          {(index) => (
            <circle
              data-testid="module-symbol"
              cx={
                left() +
                textWidth() +
                LAYOUT.symbolGap +
                index * LAYOUT.symbolPitch +
                LAYOUT.symbolRadius
              }
              cy={LAYOUT.wordmarkCapTop + TEXT_STYLES.wordmark.heightPx / 2}
              r={LAYOUT.symbolRadius}
              fill={FIXED_COLOURS.moduleSymbol}
            />
          )}
        </For>
      </Show>
    </g>
  );
};

/** Props of {@link StatusLines}. */
interface StatusLinesProps {
  readonly keys: readonly TranslationKey[];
  readonly i18n: Translator;
}

/** Grey lines bottom left; the last one is followed by an hourglass. */
const StatusLines: Component<StatusLinesProps> = (props) => {
  const texts = (): readonly string[] => props.keys.map((key) => plainText(props.i18n, key));
  const lastTop = (): number => LAYOUT.firstLineCapTop + (texts().length - 1) * LAYOUT.linePitch;
  const lastWidth = (): number => textWidthPx(texts().at(-1) ?? "");
  return (
    <g data-testid="status-lines">
      <For each={texts()}>
        {(text, index) => (
          <ScreenText
            textClass="text"
            x={LAYOUT.linesX}
            y={baselineOf(LAYOUT.firstLineCapTop + index() * LAYOUT.linePitch, "text")}
            fill={FIXED_COLOURS.statusGrey}
          >
            {text}
          </ScreenText>
        )}
      </For>
      <HourglassSymbol
        x={LAYOUT.linesX + lastWidth() + LAYOUT.hourglassGap}
        y={lastTop() - 2}
        size={LAYOUT.hourglassSize}
        colour={FIXED_COLOURS.statusGrey}
      />
    </g>
  );
};

/** Props of the full screens of the power area. */
export interface BootScreenProps {
  /** The status lines in order (C3-PWR-011, C3-PWR-026). */
  readonly textKeys: readonly TranslationKey[];
  readonly i18n: Translator;
}

/**
 * The splash screen (C3-PWR-011): full screen white in both palettes, the neutral wordmark
 * followed by three round module symbols, and three grey status lines with an hourglass bottom
 * left.
 */
export const SplashScreen: Component<BootScreenProps> = (props) => (
  <g data-testid="splash">
    <rect width={SCREEN_WIDTH} height={SCREEN_HEIGHT} fill={FIXED_COLOURS.white} />
    <Wordmark name={props.i18n.t("device.monitorC3.name")} withSymbols={true} />
    <StatusLines keys={props.textKeys} i18n={props.i18n} />
  </g>
);

/**
 * The shutdown image (C3-PWR-026): grey `#CCCCCC`, the neutral wordmark centred, `Shutdown...` and
 * an hourglass bottom left.
 */
export const ShutdownScreen: Component<BootScreenProps> = (props) => (
  <g data-testid="shutdown">
    <rect width={SCREEN_WIDTH} height={SCREEN_HEIGHT} fill={FIXED_COLOURS.shutdownBackground} />
    <Wordmark name={props.i18n.t("device.monitorC3.name")} withSymbols={false} />
    <StatusLines keys={props.textKeys} i18n={props.i18n} />
  </g>
);
