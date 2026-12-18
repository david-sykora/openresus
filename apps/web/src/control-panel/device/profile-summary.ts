import type { AnyDeviceDefinition } from "@openresus/device-sdk";
import { MONITOR_G1_DEFAULT_ENERGY_J, SETUP_PROFILE_SCHEMAS } from "@openresus/protocol";
import type { DeviceId, MonitorCapabilities, MonitorD3SetupProfile } from "@openresus/protocol";

/** The summary chips of the profile card, in the order they are drawn (PV-09). */
export type SummaryChipId = "start" | "mode" | "energy" | "metronome" | "transmission";

/** Ordered ids of the chips. */
export const SUMMARY_CHIP_IDS: readonly SummaryChipId[] = [
  "start",
  "mode",
  "energy",
  "metronome",
  "transmission",
];

/**
 * The chips the card draws, in the order of {@link SUMMARY_CHIP_IDS} (NT-07): the energy chip needs
 * a monitor of the session that can shock, the metronome chip one with a metronome.
 *
 * @param capabilities - What the session as a whole can do.
 */
export function visibleChipIds(capabilities: MonitorCapabilities): readonly SummaryChipId[] {
  return SUMMARY_CHIP_IDS.filter(
    (id) =>
      (id !== "energy" || capabilities.shock) && (id !== "metronome" || capabilities.metronome),
  );
}

/** What a model's profile says for each chip; `undefined` is shown as a dash. */
export type SummaryValues = Readonly<Record<SummaryChipId, string | undefined>>;

/** The words the mapping needs, supplied by the view so that the mapping stays pure. */
export interface SummaryText {
  /** The device's label of a choice of a field (the settings editor's), the value itself without one. */
  readonly option: (path: string, value: string | number) => string;
  /** The word of an operating mode ("manual", "aed", "advisory"). */
  readonly mode: (mode: string) => string;
  /** A list of energies as joules: "200 / 300 / 360 J". */
  readonly joules: (energies: readonly number[]) => string;
  /** "on 30:2" for a running metronome ratio. */
  readonly metronomeOn: (ratio: string) => string;
  /** "off". */
  readonly metronomeOff: string;
  /** "Manual X · AED Y" when the two differ. */
  readonly both: (manual: string, aed: string) => string;
}

const NONE: SummaryValues = {
  start: undefined,
  mode: undefined,
  energy: undefined,
  metronome: undefined,
  transmission: undefined,
};

/** Reads the chips out of the values of one model's profile. */
type SummaryReader = (
  profile: unknown,
  definition: AnyDeviceDefinition,
  text: SummaryText,
) => SummaryValues;

/** The mode the device starts in, which the device's own `startMode` derived value computes (L15-PWR-010). */
function derivedStartMode(definition: AnyDeviceDefinition, profile: unknown): string | undefined {
  const derived = definition.derivedSetupValues.find((item) => item.id === "startMode");
  const value: unknown = derived?.compute(profile);
  return typeof value === "string" ? value : undefined;
}

interface L15ManualEnergies {
  readonly energyProtocolJ: readonly number[] | null;
  readonly padsDefaultEnergyJ: number;
}

/**
 * The energies of the Energy chip of MonitorL15. The default of OQ-378: a profile without a manual
 * energy protocol shows the default energy of the pads.
 */
function l15Energies(manual: L15ManualEnergies): readonly number[] {
  return manual.energyProtocolJ ?? [manual.padsDefaultEnergyJ];
}

function readMonitorL15(
  profile: unknown,
  definition: AnyDeviceDefinition,
  text: SummaryText,
): SummaryValues {
  const parsed = SETUP_PROFILE_SCHEMAS["monitor-l15"].safeParse(profile);
  if (!parsed.success) {
    return NONE;
  }
  const { simulation, manual, metronome, transmission } = parsed.data;
  const startMode = derivedStartMode(definition, parsed.data);
  return {
    start: text.option("simulation.startMode", simulation.startMode),
    mode: startMode === undefined ? undefined : text.mode(startMode),
    energy: text.joules(l15Energies(manual)),
    metronome: metronome.metronome
      ? text.metronomeOn(metronome.adultNoAirwayRatio)
      : text.metronomeOff,
    transmission: transmission.defaultSite ?? transmission.sites[0],
  };
}

/**
 * The "Default mode" chip of MonitorC3 (OQ-851): a dash, because the key pressed at switch-on
 * decides the mode (C3-PWR-020).
 */
const C3_DEFAULT_MODE_CHIP: string | undefined = undefined;

/** One text when the manual and the AED value are the same value, else both. */
function bothOrOne<TValue>(
  manual: TValue,
  aed: TValue,
  textOf: (value: TValue, mode: "manual" | "aed") => string,
  text: SummaryText,
): string {
  return manual === aed
    ? textOf(manual, "manual")
    : text.both(textOf(manual, "manual"), textOf(aed, "aed"));
}

function readMonitorC3(
  profile: unknown,
  _definition: AnyDeviceDefinition,
  text: SummaryText,
): SummaryValues {
  const parsed = SETUP_PROFILE_SCHEMAS["monitor-c3"].safeParse(profile);
  if (!parsed.success) {
    return NONE;
  }
  const { simulation, defib, metronome, telemetry } = parsed.data;
  return {
    start: text.option("simulation.startMode", simulation.startMode),
    mode: C3_DEFAULT_MODE_CHIP,
    energy: bothOrOne(
      defib.autoEnergyManualAdultJ,
      defib.autoEnergyAedAdultJ,
      (value) =>
        value === "off" ? text.option("defib.autoEnergyManualAdultJ", value) : text.joules([value]),
      text,
    ),
    metronome: bothOrOne(
      metronome.autostartManual,
      metronome.autostartAed,
      (value, mode) =>
        text.option(
          mode === "manual" ? "metronome.autostartManual" : "metronome.autostartAed",
          value,
        ),
      text,
    ),
    // The default destination of the telemetry group, else the first destination (C3-SET-156).
    transmission: telemetry.defaultDestination ?? telemetry.destinations.at(0)?.name,
  };
}

/**
 * The reader of MonitorB8: only the `start` chip, from `simulation.startMode`; every other chip is
 * a dash (PR-11). The card leaves out the energy and metronome chips of a session without them
 * (`visibleChipIds`, NT-07); `mode` and `transmission` show the dash for this model.
 */
function readMonitorB8(
  profile: unknown,
  _definition: AnyDeviceDefinition,
  text: SummaryText,
): SummaryValues {
  const parsed = SETUP_PROFILE_SCHEMAS["monitor-b8"].safeParse(profile);
  if (!parsed.success) {
    return NONE;
  }
  return { ...NONE, start: text.option("simulation.startMode", parsed.data.simulation.startMode) };
}

/** The metronome chip of MonitorD3: off, a ratio, or compressions only (D3-SET-457, D3-SET-458). */
function d3Metronome(cpr: MonitorD3SetupProfile["cpr"], text: SummaryText): string {
  if (!cpr.metronome) {
    return text.metronomeOff;
  }
  return cpr.modeAdu === "compressionOnly"
    ? text.option("cpr.modeAdu", cpr.modeAdu)
    : text.metronomeOn(cpr.modeAdu);
}

/**
 * The reader of MonitorD3. `start` and `mode` are dashes, because the mode knob decides
 * (D3-PWR-004, D3-PWR-018), and `transmission` is a dash, because the model has no network (MD-2).
 * `energy` is the manual default energy and the AED energies of the adult category up to the shock
 * series, one text when they are equal, else both; `metronome` is `cpr.metronome` with the adult
 * mode.
 */
function readMonitorD3(
  profile: unknown,
  _definition: AnyDeviceDefinition,
  text: SummaryText,
): SummaryValues {
  const parsed = SETUP_PROFILE_SCHEMAS["monitor-d3"].safeParse(profile);
  if (!parsed.success) {
    return NONE;
  }
  const { manual, aed, cpr } = parsed.data;
  const manualEnergies = [manual.defaultEnergyAdu];
  const aedEnergies = [aed.energyAdu1, aed.energyAdu2, aed.energyAdu3].slice(0, aed.shockSeries);
  const same =
    manualEnergies.length === aedEnergies.length &&
    manualEnergies.every((energy, index) => energy === aedEnergies.at(index));
  return {
    ...NONE,
    energy: same
      ? text.joules(manualEnergies)
      : text.both(text.joules(manualEnergies), text.joules(aedEnergies)),
    metronome: d3Metronome(cpr, text),
  };
}

/**
 * The reader of MonitorG1 (G1-SET-005): a dash for every chip except the energy, which is the
 * fixed default of the model (200 J); the profile has no field to read it from (G1-SET-001).
 */
function readMonitorG1(
  profile: unknown,
  _definition: AnyDeviceDefinition,
  text: SummaryText,
): SummaryValues {
  if (!SETUP_PROFILE_SCHEMAS["monitor-g1"].safeParse(profile).success) {
    return NONE;
  }
  return { ...NONE, energy: text.joules([MONITOR_G1_DEFAULT_ENERGY_J]) };
}

/**
 * The reader of a model: the per-model mapping from a loaded profile to the chips of the profile
 * card (PV-09). The switch is exhaustive, so a model without a reader does not compile.
 */
function readerOf(model: DeviceId): SummaryReader {
  switch (model) {
    case "monitor-l15":
      return readMonitorL15;
    case "monitor-c3":
      return readMonitorC3;
    case "monitor-b8":
      return readMonitorB8;
    case "monitor-d3":
      return readMonitorD3;
    case "monitor-g1":
      return readMonitorG1;
    default: {
      const unexpected: never = model;
      return unexpected;
    }
  }
}

/**
 * The values of the summary chips for one profile of one model. A profile that does not match the
 * model's schema gives dashes.
 *
 * @param model - The device model of the profile.
 * @param profile - The values of the profile, as loaded.
 * @param definition - The definition of the model, whose derived values compute the start mode.
 * @param text - The words of the view.
 */
export function profileSummary(
  model: DeviceId,
  profile: unknown,
  definition: AnyDeviceDefinition,
  text: SummaryText,
): SummaryValues {
  return readerOf(model)(profile, definition, text);
}
