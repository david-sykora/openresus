import { For, Show } from "solid-js";

import type { LayoutElement, LayoutRect } from "@openresus/device-sdk";
import { FixedStage, Hotspot, SubStage } from "@openresus/device-sdk/stage";

import { useTranslator } from "../i18n/translator-context.js";
import styles from "./LayoutProof.module.css";
import { TestPattern } from "./TestPattern.js";

import type { DevLayoutEntry } from "../devices/registry.js";
import type { HotspotEventKind, HotspotEventRecord } from "./hotspot-event.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link LayoutProof}. */
export interface LayoutProofProps {
  /** The device to show. */
  readonly entry: DevLayoutEntry;
  /** Called for every hotspot event, to show the last one. */
  readonly onEvent: (event: HotspotEventRecord) => void;
}

function imageStyle(image: LayoutRect): JSX.CSSProperties {
  return {
    left: `${String(image.x)}px`,
    top: `${String(image.y)}px`,
    width: `${String(image.width)}px`,
    height: `${String(image.height)}px`,
  };
}

/**
 * The device front image on the stage of the device (the art rectangle of its generated layout,
 * ADR 0026), clipped to the stage, with every
 * generated hotspot drawn in debug mode and the screen element of the device
 * (`display_area` or `monitor_area`) as a sub-stage with a test pattern. It
 * proves the layout pipeline from SVG to stage.
 */
export const LayoutProof: Component<LayoutProofProps> = (props) => {
  const { t } = useTranslator();

  const elements = (): readonly LayoutElement[] => Object.values(props.entry.layout.elements);
  const hotspots = (): readonly LayoutElement[] =>
    elements().filter((element) => element.id !== props.entry.screenElementId);
  const displayArea = (): LayoutElement | undefined =>
    elements().find((element) => element.id === props.entry.screenElementId);
  const report =
    (id: string, kind: HotspotEventKind): (() => void) =>
    () => {
      props.onEvent({ id, kind });
    };

  return (
    <FixedStage stage={props.entry.layout.stage}>
      <img
        class={styles["image"]}
        src={props.entry.imageUrl}
        alt={t("common.dev.layout.imageAlt", { deviceId: props.entry.id })}
        style={imageStyle(props.entry.layout.image)}
        draggable={false}
      />
      <Show when={displayArea()}>
        {(area) => (
          <SubStage
            surface={props.entry.screenSurface}
            area={area()}
            fit={props.entry.screenFit ?? "contain"}
          >
            <TestPattern />
          </SubStage>
        )}
      </Show>
      <For each={hotspots()}>
        {(element) => (
          <Hotspot
            element={element}
            label={t("common.dev.layout.hotspotLabel", { id: element.id })}
            debug
            onDown={report(element.id, "down")}
            onUp={report(element.id, "up")}
            onClick={report(element.id, "click")}
          />
        )}
      </For>
    </FixedStage>
  );
};
