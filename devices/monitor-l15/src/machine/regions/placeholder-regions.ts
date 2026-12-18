import { machineSetup } from "../machine-setup.js";

/**
 * Regions of 13-statechart that are not in 1.0 (docs/ideas.md). Each has a
 * single idle state so the structure of 13-statechart exists; a feature
 * that fills one in replaces the placeholder and keeps the region name.
 */

/** Invasive pressure: not in 1.0 (docs/ideas.md). */
export const ipRegion = machineSetup.createStateConfig({ initial: "idle", states: { idle: {} } });

/** Temperature: not in 1.0 (docs/ideas.md). */
export const tempRegion = machineSetup.createStateConfig({ initial: "idle", states: { idle: {} } });

/** Trends: not in 1.0 (docs/ideas.md). */
export const trendsRegion = machineSetup.createStateConfig({
  initial: "idle",
  states: { idle: {} },
});

/** Printer: not in 1.0 (docs/ideas.md). */
export const printerRegion = machineSetup.createStateConfig({
  initial: "idle",
  states: { idle: {} },
});

/** Event log and event marking: not in 1.0 (docs/ideas.md). */
export const eventsRegion = machineSetup.createStateConfig({
  initial: "idle",
  states: { idle: {} },
});

/** Wireless menu and status: not in 1.0 (docs/ideas.md). */
export const wirelessRegion = machineSetup.createStateConfig({
  initial: "idle",
  states: { idle: {} },
});

/**
 * Alarm system: not in 1.0 (docs/ideas.md). The device shows no alarm, plays
 * no alarm tone and flashes no LED (AL01 to AL03); `ALARMS` has no effect
 * (AL01).
 */
export const alarmsRegion = machineSetup.createStateConfig({
  initial: "off",
  states: { off: {} },
});
