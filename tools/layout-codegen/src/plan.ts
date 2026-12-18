import { posix } from "node:path";

import { buildLayout } from "./build-layout.js";
import { CONFIG_FILE_NAME, parseLayoutConfig } from "./config.js";
import { LayoutCodegenError } from "./errors.js";
import { generateLayoutSource } from "./generate.js";

import type { SourceFormatter } from "./generate.js";
import type { SystemAccess } from "./system.js";

/** Repository folder that holds one folder per device. */
export const DEVICES_DIR = "devices";

/** The generated file of a device is known. */
export interface PlanReady {
  readonly kind: "ready";
  readonly device: string;
  /** Repository-relative path of the generated file. */
  readonly outputPath: string;
  /** Content the generated file must have. */
  readonly source: string;
  readonly elementCount: number;
}

/** The SVG does not allow a layout (exit code 1). */
export interface PlanProblems {
  readonly kind: "problems";
  readonly device: string;
  readonly problems: readonly string[];
}

/** The configuration or a file it names is unusable (exit code 2). */
export interface PlanConfigError {
  readonly kind: "config-error";
  readonly device: string;
  readonly message: string;
}

/** What to do for one device with a layout configuration. */
export type DevicePlan = PlanReady | PlanProblems | PlanConfigError;

async function planConfiguredDevice(
  device: string,
  configText: string,
  system: SystemAccess,
  format: SourceFormatter,
): Promise<DevicePlan> {
  const configPath = posix.join(DEVICES_DIR, device, CONFIG_FILE_NAME);
  try {
    const config = parseLayoutConfig(configText, configPath);
    const svgPath = posix.join(DEVICES_DIR, device, config.svg);
    const svgText = system.readTextFile(svgPath);
    if (svgText === undefined) {
      throw new LayoutCodegenError(`${configPath}: svg file not found: ${svgPath}`);
    }
    const result = buildLayout(config, svgText);
    if (result.kind === "problems") {
      return { kind: "problems", device, problems: result.problems };
    }
    return {
      kind: "ready",
      device,
      outputPath: posix.join(DEVICES_DIR, device, config.output),
      source: await generateLayoutSource(result.layout, format),
      elementCount: result.layout.elements.length,
    };
  } catch (error: unknown) {
    // A configuration problem is reported with its message and exit code 2;
    // anything else is a defect of the tool and is rethrown.
    if (error instanceof LayoutCodegenError) {
      return { kind: "config-error", device, message: error.message };
    }
    throw error;
  }
}

/**
 * Plans every device folder that has a `layout.config.json` (devices without one are
 * not layout devices and are skipped). Nothing is written.
 */
export async function planDevices(
  system: SystemAccess,
  format: SourceFormatter,
): Promise<readonly DevicePlan[]> {
  const plans: DevicePlan[] = [];
  for (const device of system.listDirectories(DEVICES_DIR)) {
    const configText = system.readTextFile(posix.join(DEVICES_DIR, device, CONFIG_FILE_NAME));
    if (configText !== undefined) {
      plans.push(await planConfiguredDevice(device, configText, system, format));
    }
  }
  return plans;
}
