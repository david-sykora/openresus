import type { StageSize } from "@openresus/device-sdk/stage";

/**
 * The logical size of the screen, in screen px (C3-SCR-001). The sub-stage scales it into
 * `monitor_area` with one uniform scale and no letterbox (C3-SCR-099).
 */
export const SCREEN_SURFACE: StageSize = { width: 640, height: 480 };
