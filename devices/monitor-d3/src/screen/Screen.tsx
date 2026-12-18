import { Match, Show, Switch } from "solid-js";

import "./fonts.module.css";
import type { FrameScheduler } from "@openresus/device-sdk/sweep";
import type { Translator } from "@openresus/i18n";
import type { Clock } from "@openresus/kernel";

import { BrightnessOverlay } from "./BrightnessOverlay.js";
import { MainScreen } from "./MainScreen.js";
import { ClosingScreen, CountdownScreen, SplashScreen } from "./PowerScreens.js";
import styles from "./Screen.module.css";
import { SCREEN_THEME } from "./theme.js";

import type { MachineSnapshot, PaletteId, PowerState, ScreenView } from "../machine/index.js";
import type { PaletteColours } from "./palette.js";
import type { TherapyColours } from "./theme.js";
import type { Accessor, Component } from "solid-js";

/** What the main screen reads besides the palette: the machine state and the clock. */
export interface MainSources {
  readonly snapshot: Accessor<MachineSnapshot>;
  /** The clock time at the last whole second of the clock or of the runtime. */
  readonly tick: Accessor<number>;
  /** The injected session clock; the sweeps draw for its time (D3-SCR-005). */
  readonly clock: Clock;
  /** Overrides whether a menu panel or a dialog is open (D3-SCR-019); by default the state of the machine says it. */
  readonly panelOpen?: boolean;
  readonly scheduler?: FrameScheduler;
}

/** Props of {@link Screen}. */
export interface ScreenProps {
  /** What the surface shows. */
  readonly view: ScreenView;
  /** The power state, for the tests of the page. */
  readonly powerState: PowerState;
  /** Whether the device is powered for the status (D3-PWR-094). */
  readonly powered: boolean;
  /** The palette in force (D3-SET-020); it colours the main screen only (D3-SCR-084). */
  readonly palette: PaletteId;
  /** The brightness level in force, 1 to 10 (D3-SCR-079). */
  readonly brightness: number;
  /** The count of the switch-off countdown. */
  readonly countdown: number;
  /** What the main screen draws from; `undefined` for a screen that never shows it. */
  readonly main?: MainSources;
  readonly i18n: Translator;
}

/** The colour tokens of a palette (D3-SCR-085). */
export function coloursOf(palette: PaletteId): PaletteColours {
  return palette === "highContrast"
    ? SCREEN_THEME.palettes.highContrast
    : SCREEN_THEME.palettes.fullColour;
}

/** The therapy colours of 07 and 08 of a palette. */
export function therapyColoursOf(palette: PaletteId): TherapyColours {
  return palette === "highContrast"
    ? SCREEN_THEME.therapy.highContrast
    : SCREEN_THEME.therapy.fullColour;
}

/** The background of the surface: black while it shows nothing, the palette background on the main screen. */
function backgroundOf(view: ScreenView, palette: PaletteId): string {
  return view === "main" ? coloursOf(palette).background : SCREEN_THEME.dark;
}

/**
 * The screen of MonitorD3: dark in `off` and `noPower`, the splash, the switch-off countdown and the
 * closing screen (D3-PWR-011, D3-PWR-020, D3-PWR-023), and while the device is `on` the main screen
 * in the palette in force (D3-SCR-006 to D3-SCR-058). The brightness overlay lies over every
 * screen (D3-SCR-088). Its texts use the three faces that `fonts.module.css` declares (D3-SCR-116).
 */
export const Screen: Component<ScreenProps> = (props) => (
  <div
    class={styles["screen"]}
    style={{ "background-color": backgroundOf(props.view, props.palette) }}
    data-testid="monitor-d3-screen"
    data-powered={props.powered ? "true" : "false"}
    data-power-state={props.powerState}
    data-screen={props.view}
    data-palette={props.palette}
  >
    <Switch>
      <Match when={props.view === "splash"}>
        <SplashScreen i18n={props.i18n} />
      </Match>
      <Match when={props.view === "main" && props.main}>
        {(main) => (
          <MainScreen
            snapshot={main().snapshot}
            tick={main().tick}
            clock={main().clock}
            colours={coloursOf(props.palette)}
            therapyColours={therapyColoursOf(props.palette)}
            i18n={props.i18n}
            {...(main().panelOpen === undefined ? {} : { panelOpen: main().panelOpen })}
            {...(main().scheduler === undefined ? {} : { scheduler: main().scheduler })}
          />
        )}
      </Match>
      <Match when={props.view === "countdown"}>
        <CountdownScreen count={props.countdown} i18n={props.i18n} />
      </Match>
      <Match when={props.view === "closing"}>
        <ClosingScreen i18n={props.i18n} />
      </Match>
    </Switch>
    <Show when={props.view !== "dark"}>
      <BrightnessOverlay level={props.brightness} />
    </Show>
  </div>
);
