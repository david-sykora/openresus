import { For, createSignal, untrack } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Fader } from "../Fader.js";
import styles from "./Gallery.module.css";

import type { FaderOrientation } from "../fader-math.js";
import type { FaderTone } from "../Fader.js";
import type { Component } from "solid-js";

/** The tones of the samples, in the order of the gallery. */
const TONES: readonly FaderTone[] = ["sent", "draft", "trend", "disabled"];

/** Where the sample of a running change ends, so the gallery shows the marker of the target (MX-117). */
const TREND_TARGET = 250;

/** Props of {@link SampleFader}. */
interface SampleFaderProps {
  readonly orientation: FaderOrientation;
  readonly tone: FaderTone;
  /** The accessible name of the slider. */
  readonly label: string;
  /** The value the sample starts at. */
  readonly initial: number;
}

/** A heart-rate fader (0 to 300) that follows its own input, so the sample can be operated. */
const SampleFader: Component<SampleFaderProps> = (props) => {
  const { t } = useTranslator();
  const [value, setValue] = createSignal(untrack(() => props.initial));
  return (
    <Fader
      label={props.label}
      valueText={t("controlPanel.ui.gallery.run.faderValueText", { value: String(value()) })}
      orientation={props.orientation}
      min={0}
      max={300}
      step={1}
      largeStep={10}
      value={value()}
      decimals={0}
      tone={props.tone}
      target={props.tone === "trend" ? TREND_TARGET : undefined}
      onInput={setValue}
      onCommit={setValue}
    />
  );
};

/** The name of a tone in the words of the catalogue. */
function useToneNames(): (tone: FaderTone) => string {
  const { t } = useTranslator();
  return (tone) => {
    switch (tone) {
      case "sent":
        return t("controlPanel.ui.gallery.run.toneSent");
      case "draft":
        return t("controlPanel.ui.gallery.run.toneDraft");
      case "trend":
        return t("controlPanel.ui.gallery.run.toneTrend");
      case "disabled":
        return t("controlPanel.ui.gallery.run.toneDisabled");
      default: {
        const unexpected: never = tone;
        return unexpected;
      }
    }
  };
}

/**
 * The faders of the run screen (MX-01, MX-02): vertical and horizontal in every tone, the trend tone
 * with the marker of its target (MX-117), and a vertical one in a container of 60 px, whose track is
 * still 80 px high.
 */
export const RunFaderSamples: Component = () => {
  const { t } = useTranslator();
  const toneName = useToneNames();
  return (
    <div class={styles["paperBlock"]}>
      <h3 class={styles["subheading"]}>{t("controlPanel.ui.gallery.run.runFaders")}</h3>
      <div class={styles["faderRow"]}>
        <For each={TONES}>
          {(tone, index) => (
            <div class={styles["faderBox"]}>
              <SampleFader
                orientation="vertical"
                tone={tone}
                initial={60 + index() * 50}
                label={t("controlPanel.ui.gallery.run.faderVertical", { tone: toneName(tone) })}
              />
            </div>
          )}
        </For>
        <div class={styles["faderBoxShort"]}>
          <SampleFader
            orientation="vertical"
            tone="sent"
            initial={150}
            label={t("controlPanel.ui.gallery.run.faderShort")}
          />
        </div>
      </div>
      <div class={styles["faderColumn"]}>
        <For each={TONES}>
          {(tone, index) => (
            <SampleFader
              orientation="horizontal"
              tone={tone}
              initial={80 + index() * 50}
              label={t("controlPanel.ui.gallery.run.faderHorizontal", { tone: toneName(tone) })}
            />
          )}
        </For>
      </div>
    </div>
  );
};
