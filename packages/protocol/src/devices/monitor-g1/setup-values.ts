/**
 * Fixed values of MonitorG1 (G1-PLT-020, G1-SET-002). The model has no setup field: the defaults
 * are part of the specification and no profile, command or setting changes them.
 */

/** Selectable shock energies in joules, one list for asynchronous and synchronised shocks (G1-DEF-001). */
export const G1_ENERGIES_J = [50, 75, 100, 120, 150, 170, 200, 360] as const;

/** Shock energy of MonitorG1 at the start, in joules (G1-DEF-001, G1-SET-002). */
export const MONITOR_G1_DEFAULT_ENERGY_J = 200;

/** Lowest pacing rate of MonitorG1 in pulses per minute (G1-PAC-002). */
export const MONITOR_G1_MIN_PACING_RATE_PPM = 30;

/** Highest pacing rate of MonitorG1 in pulses per minute (G1-PAC-002). */
export const MONITOR_G1_MAX_PACING_RATE_PPM = 180;

/** Highest pacing current of MonitorG1 in milliamperes (G1-PAC-003). */
export const MONITOR_G1_MAX_PACING_CURRENT_MA = 200;
