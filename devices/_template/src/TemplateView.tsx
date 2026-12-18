import { createMemo } from "solid-js";

import { Hotspot, SubStage } from "@openresus/device-sdk/stage";
import type { Translator } from "@openresus/i18n";

import { deviceFrontUrl } from "./device-front.js";
import { deviceLayout } from "./layout.generated.js";
import { isPowered } from "./machine/index.js";
import { SCREEN_SURFACE } from "./screen/layout.js";
import { SCREEN_THEME } from "./screen/theme.js";
import styles from "./TemplateView.module.css";

import type { TemplateRuntime } from "./runtime.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link TemplateView}. */
export interface TemplateViewProps {
  readonly runtime: TemplateRuntime;
  readonly i18n: Translator;
}

/** The size of the device image, in stage px (the layout image rectangle). */
function imageStyle(): JSX.CSSProperties {
  const { x, y, width, height } = deviceLayout.image;
  return {
    left: `${String(x)}px`,
    top: `${String(y)}px`,
    width: `${String(width)}px`,
    height: `${String(height)}px`,
  };
}

/**
 * The scene of the template device: the device front, one hotspot (the power
 * button) that sends `power.toggle`, and a sub-stage in the display area that
 * shows the state of the machine as a colour. It holds no device logic (UI-41).
 *
 * The accessible name of the hotspot is a catalogue text that exists for every
 * layout element (`common.dev.layout.hotspotLabel`); a real device adds keys of
 * its own to the i18n catalogues.
 */
export const TemplateView: Component<TemplateViewProps> = (props) => {
  const powered = createMemo(() => isPowered(props.runtime.snapshot()));
  const screenStyle = (): JSX.CSSProperties => ({
    "background-color": SCREEN_THEME.fullColour[powered() ? "on" : "off"],
  });
  return (
    <div class={styles["root"]} data-testid="device-template">
      <img class={styles["image"]} src={deviceFrontUrl} alt="" style={imageStyle()} />
      <SubStage surface={SCREEN_SURFACE} area={deviceLayout.elements.display_area}>
        <div
          class={styles["screen"]}
          style={screenStyle()}
          data-testid="template-screen"
          data-powered={powered() ? "true" : "false"}
        />
      </SubStage>
      <Hotspot
        element={deviceLayout.elements.power_button_outline}
        label={props.i18n.t("common.dev.layout.hotspotLabel", { id: "power_button_outline" })}
        onClick={() => {
          props.runtime.send({ type: "power.toggle" });
        }}
      />
    </div>
  );
};
