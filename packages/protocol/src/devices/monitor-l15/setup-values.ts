import { z } from "zod";

/**
 * Value lists and shared value schemas of the setup profile. Choices are
 * closed unions: a value outside its list is rejected.
 */

/** Lowest pacing rate of MonitorL15 in pulses per minute (L15-PAC-001). */
export const MONITOR_L15_MIN_PACING_RATE_PPM = 40;

/** Highest pacing rate of MonitorL15 in pulses per minute (L15-PAC-001). */
export const MONITOR_L15_MAX_PACING_RATE_PPM = 170;

/** Selectable shock energies in joules (L15-MAN-001). */
export const SELECTABLE_ENERGIES_J = [
  2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30, 50, 70, 100, 125, 150, 175, 200, 225, 250, 275, 300, 325,
  360,
] as const;

/** Energies the pads default energy can take: the selectable energies without 20 and 30 J (L15-SET-021). */
export const PADS_DEFAULT_ENERGIES_J = [
  2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 50, 70, 100, 125, 150, 175, 200, 225, 250, 275, 300, 325, 360,
] as const;

/** Energies of the AED energy protocol in joules: the selectable energies within 150 to 360 J (L15-SET-031). */
export const AED_PROTOCOL_ENERGIES_J = [150, 175, 200, 225, 250, 275, 300, 325, 360] as const;

/** CPR interval lengths in seconds after a shock or no shock; the last entry is 30 minutes (L15-SET-036). */
export const CPR_TIMES_S = [15, 30, 45, 60, 90, 120, 180, 1800] as const;

/** Initial CPR lengths in seconds (L15-SET-039). */
export const INITIAL_CPR_TIMES_S = [15, 30, 45, 60, 90, 120, 180] as const;

/** Pre-shock CPR lengths in seconds (L15-SET-040). */
export const PRE_SHOCK_CPR_TIMES_S = [15, 30] as const;

/** NIBP initial inflation pressures in mmHg (L15-SET-075). */
export const NIBP_INITIAL_PRESSURES_MMHG = [80, 100, 120, 140, 160, 180] as const;

/** NIBP measurement intervals in minutes (L15-SET-076). */
export const NIBP_INTERVALS_MIN = [2, 3, 5, 10, 15, 30, 60] as const;

/** Menu timeouts in seconds (L15-SET-011). */
export const MENU_TIMEOUTS_S = [5, 10, 30] as const;

/** Mains line filter frequencies in hertz (L15-SET-012). */
export const LINE_FILTERS_HZ = [50, 60] as const;

/** Languages of the device screen: the locales that have a catalogue (L15-SET-014). */
export const SETUP_LANGUAGES = ["en", "cs", "uk"] as const;

/** Longest site number and device ID in characters (L15-SET-015, L15-SET-016). */
export const MAX_IDENTIFIER_LENGTH = 14;

/** Longest name of a receiving station in characters (L15-SET-121). */
export const MAX_SITE_NAME_CHARS = 14;

/** Most receiving stations a profile holds (L15-SET-121). */
export const MAX_SITE_COUNT = 72;

/** Number of events in the event list, on two pages (L15-SET-090). */
export const EVENT_LIST_LENGTH = 22;

/** The key of the first event of the list, which is always the same (L15-SET-090). */
export const FIRST_EVENT_KEY = "generic";

/** Lowest alarm volume (L15-SET-100). */
export const MIN_ALARM_VOLUME = 1;

/** Highest alarm volume (L15-SET-100). */
export const MAX_ALARM_VOLUME = 10;

/** Number of digits of the AED passcode (L15-SET-030). */
export const PASSCODE_LENGTH = 4;

// Four decimal digits, kept as text so that leading zeros survive.
const PASSCODE_PATTERN = /^[0-9]{4}$/u;

/** A shock energy in joules from the selectable energies. */
export const EnergySchema = z.literal(SELECTABLE_ENERGIES_J);

/** A pads default energy in joules (the selectable energies without 20 and 30 J). */
export const PadsDefaultEnergySchema = z.literal(PADS_DEFAULT_ENERGIES_J);

/** The four-digit passcode of the AED manual access. */
export const PasscodeSchema = z.string().regex(PASSCODE_PATTERN);

/** The ECG leads the device can show (L15-ECG-001). */
export const EcgLeadSchema = z.enum([
  "I",
  "II",
  "III",
  "aVR",
  "aVL",
  "aVF",
  "V1",
  "V2",
  "V3",
  "V4",
  "V5",
  "V6",
]);

/** A source of the waveform channels 2 and 3 other than an ECG lead. */
export const ChannelWaveformSchema = z.enum(["none", "spo2", "co2", "p1", "p2", "trend"]);

/** A non-empty text of at most 14 characters, the length of a site name. */
export const SiteNameSchema = z.string().min(1).max(MAX_SITE_NAME_CHARS);

/** A text of at most 14 characters, the length of the site number and the device ID. */
export const ShortIdentifierSchema = z.string().max(MAX_IDENTIFIER_LENGTH);

/** An ECG lead. */
export type EcgLead = z.infer<typeof EcgLeadSchema>;
