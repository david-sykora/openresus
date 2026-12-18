import { For } from "solid-js";

import type { TranslationKey } from "@openresus/i18n";

import { plainText } from "../plain-text.js";
import { HeaderBand } from "./HeaderBand.js";
import { SCREEN_SURFACE, SOFTWARE_VERSION } from "./layout.js";
import { SPLASH } from "./panel-layout.js";
import { useScreen } from "./screen-context.js";
import { ScreenText } from "./ScreenText.js";
import { BOOT_COLOURS, areaColours } from "./theme.js";
import { areaHeight } from "./vital-layout.js";

import type { VitalAreaId } from "./vital-layout.js";
import type { Component } from "solid-js";

/** One header of the frame with only the headers: the area, its label and its unit (SC-003). */
interface FrameHeader {
  readonly id: VitalAreaId;
  readonly label: TranslationKey;
  readonly unit: TranslationKey | undefined;
}

/** A frame header with the top of its band. */
interface PlacedFrameHeader extends FrameHeader {
  readonly top: number;
}

const FRAME_HEADERS: readonly FrameHeader[] = [
  { id: "hr", label: "device.monitorL15.screen.header.hr", unit: undefined },
  {
    id: "spo2",
    label: "device.monitorL15.screen.header.spo2",
    unit: "device.monitorL15.screen.unit.percent",
  },
  {
    id: "co2",
    label: "device.monitorL15.screen.header.co2",
    unit: "device.monitorL15.screen.unit.mmHg",
  },
  {
    id: "p1",
    label: "device.monitorL15.screen.header.p1",
    unit: "device.monitorL15.screen.unit.mmHg",
  },
  {
    id: "p2",
    label: "device.monitorL15.screen.header.p2",
    unit: "device.monitorL15.screen.unit.mmHg",
  },
  {
    id: "nibp",
    label: "device.monitorL15.screen.header.nibp",
    unit: "device.monitorL15.screen.unit.mmHg",
  },
];

/** The first frame of the boot sequence: one white frame (SC-001, L15-PWR-001). */
export const WhiteFrame: Component = () => (
  <rect
    x={0}
    y={0}
    width={SCREEN_SURFACE.width}
    height={SCREEN_SURFACE.height}
    fill={BOOT_COLOURS.whiteFrame}
    data-testid="white-frame"
  />
);

/** The dark screen of a device that is off. */
export const OffFrame: Component = () => (
  <rect
    x={0}
    y={0}
    width={SCREEN_SURFACE.width}
    height={SCREEN_SURFACE.height}
    fill={BOOT_COLOURS.splashBackground}
    data-testid="off-frame"
  />
);

/**
 * The frame with only the vital area headers (SC-003, L15-PWR-001): the six
 * areas of the reference layout, without values, on the screen background.
 */
export const HeaderFrame: Component = () => {
  const screen = useScreen();
  const places = (): readonly PlacedFrameHeader[] => {
    let top = 0;
    return FRAME_HEADERS.map((header) => {
      const placed = { ...header, top };
      top += areaHeight(header.id);
      return placed;
    });
  };
  return (
    <g data-testid="header-frame">
      <rect
        x={0}
        y={0}
        width={SCREEN_SURFACE.width}
        height={SCREEN_SURFACE.height}
        fill={screen.palette().background}
      />
      <For each={places()}>
        {(header) => (
          <HeaderBand
            top={header.top}
            label={plainText(screen.i18n, header.label)}
            unit={header.unit === undefined ? undefined : plainText(screen.i18n, header.unit)}
            fill={areaColours(screen.palette(), header.id, header.id !== "nibp").header}
            band={screen.palette().band}
          />
        )}
      </For>
    </g>
  );
};

/** The splash screen (SC-002, L15-SCR-131): panel, red mark, product name and the self-test lines. */
export const Splash: Component = () => {
  const screen = useScreen();
  const { panel, mark } = SPLASH;
  return (
    <g data-testid="splash">
      <rect
        x={0}
        y={0}
        width={SCREEN_SURFACE.width}
        height={SCREEN_SURFACE.height}
        fill={BOOT_COLOURS.splashBackground}
      />
      <rect {...panel} fill={BOOT_COLOURS.splashPanel} />
      <rect
        x={mark.x + mark.border / 2}
        y={mark.y + mark.border / 2}
        width={mark.width - mark.border}
        height={mark.height - mark.border}
        fill={BOOT_COLOURS.markFill}
        stroke={BOOT_COLOURS.markBorder}
        stroke-width={mark.border}
      />
      <ScreenText
        textClass="splashName"
        x={SPLASH.centreX}
        y={SPLASH.nameBaseline}
        anchor="middle"
        fill={BOOT_COLOURS.text}
      >
        {screen.i18n.t("device.monitorL15.screen.splash.product")}
      </ScreenText>
      <ScreenText
        textClass="splashSubtitle"
        x={SPLASH.centreX}
        y={SPLASH.subtitleBaseline}
        anchor="middle"
        fill={BOOT_COLOURS.text}
      >
        {screen.i18n.t("device.monitorL15.screen.splash.subtitle")}
      </ScreenText>
      <ScreenText
        textClass="splashLine"
        x={SPLASH.linesX}
        y={SPLASH.selfTestBaseline}
        fill={BOOT_COLOURS.selfTest}
      >
        {screen.i18n.t("device.monitorL15.screen.splash.selfTest")}
      </ScreenText>
      <ScreenText
        textClass="splashLine"
        x={SPLASH.linesX}
        y={SPLASH.versionBaseline}
        fill={BOOT_COLOURS.text}
      >
        {screen.i18n.t("device.monitorL15.screen.splash.version", { version: SOFTWARE_VERSION })}
      </ScreenText>
    </g>
  );
};
