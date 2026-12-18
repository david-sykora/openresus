import { depletedHolds, lowBatteryHolds, noBatteryHolds } from "../power/battery.js";
import { layoutOf } from "../screen/mode-layout.js";
import { monitorWavesOf } from "../screen/wave-rows.js";
import { categoryOf } from "./context-holder.js";
import { ecgFactsOf, ecgSettingsOf } from "./ecg-selectors.js";
import { co2FactsOf, spo2FactsOf } from "./measurement-selectors.js";
import { nibpFactsOf } from "./nibp-selectors.js";
import { pacerAlarmFactsIn } from "./pacer-selectors.js";

import type { AlarmFacts, DisplayedBlocks, NibpValues } from "../alarm/alarm-facts.js";
import type { BlockId } from "../screen/mode-layout.js";
import type { ContextHolder } from "./context-holder.js";

/** The blocks the layout of the mode run shows, whatever panel is open (D3-ALM-009, D3-ALM-215). */
function displayedBlocksOf(holder: ContextHolder): DisplayedBlocks {
  const { context } = holder;
  const { profile } = context;
  const ids: readonly BlockId[] = layoutOf({
    mode: context.mode,
    monitorPara: profile.manual.monitorPara,
    wave2: monitorWavesOf(profile, ecgSettingsOf(holder).leadSet).wave2,
    panelOpen: false,
  }).blocks.map((block) => block.id);
  return {
    spo2: ids.includes("spo2Block"),
    pr: ids.includes("prBlock"),
    co2: ids.includes("co2Block"),
    nibp: ids.includes("nibpBlock"),
  };
}

/** The values of the NIBP result 04 displays: none while it shows dashes (D3-ALM-031, D3-ALM-032). */
function nibpValuesOf(holder: ContextHolder): NibpValues | undefined {
  const { valuesShown, lastResult } = nibpFactsOf(holder);
  return valuesShown && lastResult !== undefined
    ? { systolic: lastResult.systolic, mean: lastResult.mean, diastolic: lastResult.diastolic }
    : undefined;
}

/**
 * The facts the alarms read (D3-ALM-003): the displayed values, the ECG source and its validity,
 * the technical conditions, the NIBP result, the battery and the mode actually run, all through the
 * selectors of the measurements.
 *
 * @param holder - The snapshot of the machine, or `{ context }`.
 * @returns The facts.
 */
export function alarmFactsOf(holder: ContextHolder): AlarmFacts {
  const { context } = holder;
  const ecg = ecgFactsOf(holder);
  const spo2 = spo2FactsOf(holder);
  const co2 = co2FactsOf(holder);
  const nibp = nibpFactsOf(holder);
  const rhythm = context.patient?.rhythm;
  return {
    mode: context.mode,
    category: categoryOf(holder),
    blocks: displayedBlocksOf(holder),
    padsSource: ecgSettingsOf(holder).ecg1 === "pads",
    ecgValid: ecg.ecg1Valid,
    hr: ecg.hr,
    pacingCaptured: context.patient?.flags.pacingCaptured === true,
    rhythm:
      rhythm === undefined
        ? undefined
        : { generatorId: rhythm.generator.id, rateBpm: rhythm.rateBpm },
    thresholds: ecg.thresholds,
    leadOff: ecg.leadOff,
    padsOff: ecg.padsOff,
    ecgNoise: context.patient?.flags.ecgNoise ?? false,
    spo2: spo2.spo2,
    pr: spo2.pr,
    sensorOff: spo2.sensorOff,
    noPulse: spo2.noPulse,
    spo2Held: spo2.nibpSimul && nibp.measuring,
    etco2: co2.etco2,
    awrr: co2.awrr,
    fico2: co2.fi,
    apnea: co2.apnea,
    nibp: nibpValuesOf(holder),
    nibpCondition: nibp.condition?.key,
    lowBattery: lowBatteryHolds(context.battery, context.mains),
    noBattery: noBatteryHolds(context.battery),
    depleted: depletedHolds(context.battery, context.mains),
    pacer: pacerAlarmFactsIn(context),
  };
}
