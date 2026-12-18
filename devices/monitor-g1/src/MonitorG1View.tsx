import { createMemo } from "solid-js";

import { useFixedStage } from "@openresus/device-sdk/stage";
import type { FrameScheduler } from "@openresus/device-sdk/sweep";
import type { Translator } from "@openresus/i18n";

import { DefibrillationBlock } from "./screen/DefibrillationBlock.js";
import fonts from "./screen/fonts.module.css";
import { layoutOf } from "./screen/layout.js";
import { PacingBlock } from "./screen/PacingBlock.js";
import { classes } from "./screen/regions.js";
import styles from "./screen/Screen.module.css";
import { SCREEN_THEME, themeStyle } from "./screen/theme.js";
import { VitalRows } from "./screen/VitalRows.js";

import type { MonitorG1Runtime } from "./runtime.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link MonitorG1View}. */
export interface MonitorG1ViewProps {
  readonly runtime: MonitorG1Runtime;
  readonly i18n: Translator;
  /** Frame trigger of the sweeps; the display refresh by default, a manual one in tests. */
  readonly scheduler?: FrameScheduler | undefined;
}

/**
 * The screen of MonitorG1 (ADR 0029): one page that fills the stage in force, the landscape stage
 * of 1280 x 720 px or the portrait stage of 390 x 844 px, drawn with the fixed layout of that stage
 * and the theme `led` (G1-SCR-001). It reads the orientation from the stage context, never the
 * viewport (UI-04), and is not created again when the orientation changes: only the drawing does.
 * It holds no device logic (UI-41): it renders the state of the machine and sends the presses of the
 * controls to it. The page has a visually hidden heading and no other title (G1-SCR-022).
 */
export const MonitorG1View: Component<MonitorG1ViewProps> = (props) => {
  const stage = useFixedStage();
  const layout = createMemo(() => layoutOf(stage.orientation()));
  const context = createMemo(() => props.runtime.snapshot().context);
  const rootStyle = (): JSX.CSSProperties => ({
    ...themeStyle(SCREEN_THEME),
    width: `${String(layout().stage.width)}px`,
    height: `${String(layout().stage.height)}px`,
  });
  return (
    <div
      class={classes(fonts["face"], styles["root"])}
      style={rootStyle()}
      data-testid="monitor-g1"
      data-region="stage"
      data-orientation={layout().orientation}
    >
      <h1 class={styles["heading"]}>{props.i18n.t("device.monitorG1.screen.heading")}</h1>
      <VitalRows
        layout={layout()}
        context={context()}
        i18n={props.i18n}
        send={props.runtime.send}
        scheduler={props.scheduler}
      />
      <DefibrillationBlock
        layout={layout()}
        context={context()}
        i18n={props.i18n}
        send={props.runtime.send}
      />
      <PacingBlock
        layout={layout()}
        context={context()}
        i18n={props.i18n}
        send={props.runtime.send}
      />
    </div>
  );
};
