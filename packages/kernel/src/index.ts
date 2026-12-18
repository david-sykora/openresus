/**
 * Zero-dependency primitives: AppError, Clock, FakeClock, system clock,
 * WallClock, Rng and seeded RNG.
 *
 * @packageDocumentation
 */
export { AppError } from "./app-error.js";
export { DEFAULT_RUN_ALL_LIMIT } from "./clock.js";
export type { Clock, FakeClock, TimerCallback } from "./clock.js";
export { createFakeClock } from "./fake-clock.js";
export { createFakeWallClock } from "./fake-wall-clock.js";
export { KernelError } from "./kernel-error.js";
export type { KernelErrorCode } from "./kernel-error.js";
export type { Rng } from "./rng.js";
export { createSeededRng } from "./seeded-rng.js";
export { systemClock, systemWallClock } from "./system-clock.js";
export type { TimerHandle } from "./timer-handle.js";
export type { WallClock } from "./wall-clock.js";
