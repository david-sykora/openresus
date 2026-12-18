import {
  deviceFrontUrl as monitorB8FrontUrl,
  layout as monitorB8Layout,
  monitorB8,
} from "@openresus/device-monitor-b8";
import {
  deviceFrontUrl as monitorC3FrontUrl,
  layout as monitorC3Layout,
  monitorC3,
} from "@openresus/device-monitor-c3";
import {
  deviceFrontUrl as monitorD3FrontUrl,
  layout as monitorD3Layout,
  monitorD3,
} from "@openresus/device-monitor-d3";
import { monitorG1 } from "@openresus/device-monitor-g1";
import {
  deviceFrontUrl as monitorL15FrontUrl,
  layout as monitorL15Layout,
  monitorL15,
} from "@openresus/device-monitor-l15";
import type {
  AnyDeviceDefinition,
  DerivedSetupValue,
  DeviceLayout,
  SetupFieldDescriptor,
  SetupLabelLookups,
} from "@openresus/device-sdk";
import type { StageSize, SubStageFit } from "@openresus/device-sdk/stage";

/** What the layout developer page needs of a device. */
export interface DevLayoutEntry {
  /** The device ID, for example `monitor-l15`. */
  readonly id: string;
  /** The generated layout of the device. */
  readonly layout: DeviceLayout<string>;
  /** URL of the device front image. */
  readonly imageUrl: string;
  /** ID of the layout element that holds the device screen (`display_area`, `monitor_area` or `screen`). */
  readonly screenElementId: string;
  /** The logical size of the device screen, in screen px (L15-SCR-001, C3-SCR-001, B8-SCR-001, D3-SCR-001). */
  readonly screenSurface: StageSize;
  /**
   * How the screen surface fits its element: `contain` (uniform scale, letterboxed) when absent, or
   * `fill` (one scale per axis, no letterbox) for a device whose screen element has another aspect
   * than its surface (MonitorD3, D3-SCR-003).
   */
  readonly screenFit?: SubStageFit;
}

/** What a generated settings form needs of one device model. */
export interface SetupFormSource {
  /** The device model id. */
  readonly deviceId: string;
  /** One descriptor per leaf of the setup profile, in the order the form shows them. */
  readonly fields: readonly SetupFieldDescriptor<unknown>[];
  /** Values the form computes from the profile. */
  readonly derivedValues: readonly DerivedSetupValue<unknown>[];
  /** Label lookups of the model; absent when the model has none (the form shows raw values). */
  readonly labels: SetupLabelLookups | undefined;
}

/**
 * The devices a session can run, as device definitions. This file is the
 * only place of the web app that imports device packages. MonitorG1 is a device without art
 * (ADR 0029): it has no `devLayoutEntries` entry below.
 */
export const deviceRegistry: readonly AnyDeviceDefinition[] = [
  monitorL15,
  monitorC3,
  monitorB8,
  monitorD3,
  monitorG1,
];

/** Returns the definition of the device with this ID, or undefined when the registry has none. */
export function findDeviceDefinition(
  deviceId: string,
  definitions: readonly AnyDeviceDefinition[] = deviceRegistry,
): AnyDeviceDefinition | undefined {
  return definitions.find((definition) => definition.manifest.id === deviceId);
}

/**
 * The settings form source of a device model: its field descriptors, derived values and label
 * lookups. The web app builds no field list or catalogue key of its own.
 *
 * @param deviceId - The device model id.
 * @param definitions - The definitions to search; the registry by default.
 * @returns The source, or `undefined` when no definition has this id.
 */
export function findSetupForm(
  deviceId: string,
  definitions: readonly AnyDeviceDefinition[] = deviceRegistry,
): SetupFormSource | undefined {
  const definition = findDeviceDefinition(deviceId, definitions);
  if (definition === undefined) {
    return undefined;
  }
  return {
    deviceId,
    fields: definition.setupFields,
    derivedValues: definition.derivedSetupValues,
    labels: definition.setupLabels,
  };
}

/** The logical size of the screen of MonitorL15 (L15-SCR-001): 640 x 480 px. */
const MONITOR_L15_SCREEN_SURFACE: StageSize = { width: 640, height: 480 };

/** The logical size of the screen of MonitorC3 (C3-SCR-001): 640 x 480 px. */
const MONITOR_C3_SCREEN_SURFACE: StageSize = { width: 640, height: 480 };

/** The logical size of the screen of MonitorB8 (B8-SCR-001): the native 1280 x 1024 px of its panel. */
const MONITOR_B8_SCREEN_SURFACE: StageSize = { width: 1280, height: 1024 };

/** The logical size of the screen of MonitorD3 (D3-SCR-001): the native 800 x 480 px of its 7-inch panel. */
const MONITOR_D3_SCREEN_SURFACE: StageSize = { width: 800, height: 480 };

/** The devices the web app knows, for the layout developer page. */
export const devLayoutEntries: readonly DevLayoutEntry[] = [
  {
    id: "monitor-l15",
    layout: monitorL15Layout,
    imageUrl: monitorL15FrontUrl,
    screenElementId: "display_area",
    screenSurface: MONITOR_L15_SCREEN_SURFACE,
  },
  {
    id: "monitor-c3",
    layout: monitorC3Layout,
    imageUrl: monitorC3FrontUrl,
    screenElementId: "monitor_area",
    screenSurface: MONITOR_C3_SCREEN_SURFACE,
  },
  {
    id: "monitor-b8",
    layout: monitorB8Layout,
    imageUrl: monitorB8FrontUrl,
    screenElementId: "display_area",
    screenSurface: MONITOR_B8_SCREEN_SURFACE,
  },
  {
    id: "monitor-d3",
    layout: monitorD3Layout,
    imageUrl: monitorD3FrontUrl,
    screenElementId: "screen",
    screenSurface: MONITOR_D3_SCREEN_SURFACE,
    screenFit: "fill",
  },
];

/** Returns the entry with this device ID, or undefined for an unknown ID. */
export function findDevLayoutEntry(deviceId: string): DevLayoutEntry | undefined {
  return devLayoutEntries.find((entry) => entry.id === deviceId);
}
