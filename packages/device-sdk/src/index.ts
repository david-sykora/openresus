/**
 * DeviceLayout types, the device contract, the audio service, the menu model
 * and the re-exported clock and rng. The fixed stage components live in the
 * subpath `@openresus/device-sdk/stage`, the rotary control in
 * `@openresus/device-sdk/controls`, the sweep renderer in `@openresus/device-sdk/sweep`, the
 * shared shock advisory decision in `@openresus/device-sdk/shock-advisory` and the alarm building
 * blocks in `@openresus/device-sdk/alarms`; this root entry stays free of JSX.
 *
 * @packageDocumentation
 */
export * from "./audio/index.js";
export * from "./contract/index.js";
export * from "./menu/index.js";
export type { DeviceLayout, LayoutElement, LayoutRect, LayoutShape } from "./layout.js";
export { createFakeClock, createSeededRng } from "@openresus/kernel";
export type { Clock, FakeClock, Rng } from "@openresus/kernel";
