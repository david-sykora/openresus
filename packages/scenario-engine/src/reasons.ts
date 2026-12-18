import {
  MAX_LOCALIZED_TEXT_LENGTH,
  NUMERIC_VITAL_SHAPE,
  resolveLocalizedText,
} from "@openresus/protocol";
import type { CompleteLocalizedText, TextLocale } from "@openresus/protocol";
import type { TimelineItem } from "@openresus/timeline";

import { formatDuration } from "./time-text.js";
import { truncateText } from "./truncate.js";

import type { MatcherOf, ScenarioDefinition, ScenarioTransition, TransitionOf } from "./schema.js";

/** A vital a `patient` condition can name: the numeric vitals of the patient. */
type VitalKey = keyof typeof NUMERIC_VITAL_SHAPE;

/** How a vital reads in one language. */
interface VitalText {
  readonly name: string;
  readonly unit: string;
}

/** The words a reason is built from in one language. */
interface ReasonWords {
  readonly shock: string;
  readonly syncShock: string;
  readonly condition: string;
  readonly syncOn: string;
  readonly syncOff: string;
  readonly pacingCaptured: string;
  readonly twelveLead: string;
  readonly analysis: string;
  readonly tasksAll: string;
  readonly tasksListed: string;
  readonly needs: string;
  readonly below: string;
  readonly above: string;
  /** @param duration - How long the vital has to stay beyond its bound, as `m:ss`. */
  readonly forDuration: (duration: string) => string;
  /** The decimal separator of a number. */
  readonly decimal: string;
  /**
   * @param value - A number, already written with the decimal separator.
   * @param unit - Its unit.
   * @returns The value with its unit: `80%` and `60 mmHg` in English, `80 %` in Czech.
   */
  readonly withUnit: (value: string, unit: string) => string;
  /** The names and units of the vitals a `patient` condition can name. */
  readonly vitals: Readonly<Record<VitalKey, VitalText>>;
  /** @param duration - The elapsed time as `m:ss`. */
  readonly inPhase: (duration: string) => string;
  readonly instructor: string;
  readonly waitingFor: string;
  /** The unit of an energy: `J`, `Дж` in Ukrainian. */
  readonly joule: string;
}

/**
 * The words of the engine in every language of `TEXT_LOCALES`: the reasons a transition
 * holds are stored in the run record in every language, and the view says what a transition waits
 * for. A language added to the list is a compile error here until its words exist.
 */
const WORDS: Readonly<Record<TextLocale, ReasonWords>> = {
  en: {
    shock: "Shock",
    syncShock: "Synchronised shock",
    condition: "condition",
    syncOn: "Synchronisation switched on",
    syncOff: "Synchronisation switched off",
    pacingCaptured: "Pacing captured",
    twelveLead: "12-lead ECG acquired",
    analysis: "Rhythm analysis started",
    tasksAll: "phase tasks completed",
    tasksListed: "completed",
    needs: "requires",
    below: "below",
    above: "above",
    forDuration: (duration) => `for ${duration}`,
    decimal: ".",
    withUnit: (value, unit) => (unit === "%" ? `${value}%` : `${value} ${unit}`),
    vitals: {
      hr: { name: "heart rate", unit: "/min" },
      spo2: { name: "SpO2", unit: "%" },
      systolic: { name: "systolic pressure", unit: "mmHg" },
      diastolic: { name: "diastolic pressure", unit: "mmHg" },
      mean: { name: "mean arterial pressure", unit: "mmHg" },
      etco2: { name: "EtCO2", unit: "mmHg" },
      rr: { name: "respiratory rate", unit: "/min" },
      temperatureC: { name: "temperature", unit: "°C" },
      perfusionIndex: { name: "perfusion index", unit: "%" },
      cohb: { name: "COHb", unit: "%" },
      methb: { name: "MetHb", unit: "%" },
    },
    inPhase: (duration) => `${duration} elapsed in the phase`,
    instructor: "started by the instructor",
    waitingFor: "waiting for",
    joule: "J",
  },
  cs: {
    shock: "Výboj",
    syncShock: "Synchronizovaný výboj",
    condition: "podmínka",
    syncOn: "Synchronizace zapnuta",
    syncOff: "Synchronizace vypnuta",
    pacingCaptured: "Stimulace zachytila",
    twelveLead: "Pořízeno 12svodové EKG",
    analysis: "Spuštěna analýza rytmu",
    tasksAll: "úkoly fáze splněny",
    tasksListed: "splněno",
    needs: "vyžaduje",
    below: "pod",
    above: "nad",
    forDuration: (duration) => `po dobu ${duration}`,
    decimal: ",",
    withUnit: (value, unit) => `${value} ${unit}`,
    vitals: {
      hr: { name: "srdeční frekvence", unit: "/min" },
      spo2: { name: "SpO2", unit: "%" },
      systolic: { name: "systolický tlak", unit: "mmHg" },
      diastolic: { name: "diastolický tlak", unit: "mmHg" },
      mean: { name: "střední arteriální tlak", unit: "mmHg" },
      etco2: { name: "EtCO2", unit: "mmHg" },
      rr: { name: "dechová frekvence", unit: "/min" },
      temperatureC: { name: "teplota", unit: "°C" },
      perfusionIndex: { name: "perfuzní index", unit: "%" },
      cohb: { name: "COHb", unit: "%" },
      methb: { name: "MetHb", unit: "%" },
    },
    inPhase: (duration) => `ve fázi uplynulo ${duration}`,
    instructor: "spustil instruktor",
    waitingFor: "čeká na",
    joule: "J",
  },
  uk: {
    shock: "Розряд",
    syncShock: "Синхронізований розряд",
    condition: "умова",
    syncOn: "Синхронізацію ввімкнено",
    syncOff: "Синхронізацію вимкнено",
    pacingCaptured: "Стимуляція із захопленням",
    twelveLead: "Записано ЕКГ у 12 відведеннях",
    analysis: "Запущено аналіз ритму",
    tasksAll: "завдання фази виконано",
    tasksListed: "виконано",
    needs: "потребує",
    below: "нижче",
    above: "вище",
    forDuration: (duration) => `протягом ${duration}`,
    decimal: ",",
    withUnit: (value, unit) => `${value} ${unit}`,
    vitals: {
      hr: { name: "частота серцевих скорочень", unit: "/хв" },
      spo2: { name: "SpO2", unit: "%" },
      systolic: { name: "систолічний тиск", unit: "мм рт. ст." },
      diastolic: { name: "діастолічний тиск", unit: "мм рт. ст." },
      mean: { name: "середній артеріальний тиск", unit: "мм рт. ст." },
      etco2: { name: "EtCO2", unit: "мм рт. ст." },
      rr: { name: "частота дихання", unit: "/хв" },
      temperatureC: { name: "температура", unit: "°C" },
      perfusionIndex: { name: "перфузійний індекс", unit: "%" },
      cohb: { name: "COHb", unit: "%" },
      methb: { name: "MetHb", unit: "%" },
    },
    inPhase: (duration) => `у фазі минуло ${duration}`,
    instructor: "запустив інструктор",
    waitingFor: "очікує на",
    joule: "Дж",
  },
};

function wordsOf(locale: TextLocale): ReasonWords {
  switch (locale) {
    case "en":
      return WORDS.en;
    case "cs":
      return WORDS.cs;
    case "uk":
      return WORDS.uk;
    default: {
      const unexpected: never = locale;
      return unexpected;
    }
  }
}

/**
 * The words of the view that depend on the language.
 *
 * @param locale - The language.
 * @returns "waiting for" in that language.
 */
export function waitingText(locale: TextLocale): string {
  return wordsOf(locale).waitingFor;
}

/**
 * The label of a task in a language.
 *
 * @param definition - The scenario.
 * @param taskId - A task id.
 * @param locale - The language.
 * @returns The label; the id when the scenario has no such task.
 */
export function taskLabel(
  definition: ScenarioDefinition,
  taskId: string,
  locale: TextLocale,
): string {
  const task = [
    ...definition.phases.flatMap((phase) => phase.tasks),
    ...definition.extraTasks.flatMap((group) => group.tasks),
  ].find((candidate) => candidate.id === taskId);
  return task === undefined ? taskId : resolveLocalizedText(task.label, locale);
}

function shockEnergy(words: ReasonWords, item: TimelineItem | undefined): string {
  const payload = item?.entry.type === "defibrillate" ? item.entry.payload : undefined;
  return payload === undefined ? "" : ` ${String(payload.energyJ)} ${words.joule}`;
}

/** The condition of a `monitor` transition. */
type MonitorCondition = TransitionOf<"monitor">["condition"];

function shockReason(
  words: ReasonWords,
  condition: MatcherOf<"defibrillate">,
  item: TimelineItem | undefined,
  weightKg: number,
): string {
  const bound =
    condition.minEnergyJ ??
    (condition.minEnergyJPerKg === undefined
      ? undefined
      : Math.round(condition.minEnergyJPerKg * weightKg));
  const action = `${condition.synchronized === true ? words.syncShock : words.shock}${shockEnergy(words, item)}`;
  return bound === undefined
    ? action
    : `${action}, ${words.condition} ≥ ${String(bound)} ${words.joule}`;
}

function monitorReason(
  words: ReasonWords,
  condition: MonitorCondition,
  item: TimelineItem | undefined,
  weightKg: number,
): string {
  switch (condition.type) {
    case "defibrillate":
      return shockReason(words, condition, item, weightKg);
    case "syncChanged":
      return condition.on ? words.syncOn : words.syncOff;
    case "pacingCaptured":
      return words.pacingCaptured;
    case "twelveLeadAcquired":
      return words.twelveLead;
    case "analysisStarted":
      return words.analysis;
    default: {
      const unexpected: never = condition;
      return unexpected;
    }
  }
}

/** The condition of a `task` transition. */
type TaskCondition = TransitionOf<"task">["condition"];

/** The condition of a `patient` transition. */
type PatientCondition = TransitionOf<"patient">["condition"];

function taskReason(
  locale: TextLocale,
  condition: TaskCondition,
  definition: ScenarioDefinition,
  phaseTaskCount: number,
): string {
  const words = wordsOf(locale);
  const labels = (ids: readonly string[]): string =>
    ids.map((id) => taskLabel(definition, id, locale)).join(", ");
  const base =
    condition.tasks === "all"
      ? `${words.tasksAll} (${String(phaseTaskCount)}/${String(phaseTaskCount)})`
      : `${words.tasksListed}: ${labels(condition.tasks)}`;
  const { needs } = condition;
  return needs === undefined ? base : `${base} · ${words.needs}: ${labels(needs)}`;
}

function isVitalKey(name: string): name is VitalKey {
  return Object.hasOwn(NUMERIC_VITAL_SHAPE, name);
}

/**
 * The text of a `patient` condition: the vital by its name, the bound with its unit and the time
 * the vital must stay beyond it, `systolic pressure below 60 mmHg for 3:00`. A vital the engine
 * does not know keeps its key and gets no unit.
 */
function patientReason(words: ReasonWords, condition: PatientCondition): string {
  const known = isVitalKey(condition.vital) ? words.vitals[condition.vital] : undefined;
  const name = known?.name ?? condition.vital;
  const bound = condition.below ?? condition.above ?? 0;
  const value = String(bound).replace(".", words.decimal);
  const bounded = known === undefined ? value : words.withUnit(value, known.unit);
  const side = condition.below === undefined ? words.above : words.below;
  return `${name} ${side} ${bounded} ${words.forDuration(formatDuration(condition.forMs))}`;
}

/** What a reason is built from. */
export interface ReasonInput {
  readonly definition: ScenarioDefinition;
  readonly transition: ScenarioTransition;
  /** The item that made a `monitor` condition hold. */
  readonly item: TimelineItem | undefined;
  /** The number of tasks of the current phase, for "all tasks". */
  readonly phaseTaskCount: number;
}

function reasonIn(locale: TextLocale, input: ReasonInput): string {
  const { definition, transition } = input;
  const words = wordsOf(locale);
  let text: string;
  switch (transition.source) {
    case "monitor":
      text = monitorReason(words, transition.condition, input.item, definition.patient.weightKg);
      break;
    case "task":
      text = taskReason(locale, transition.condition, definition, input.phaseTaskCount);
      break;
    case "patient":
      text = patientReason(words, transition.condition);
      break;
    case "time":
      text = words.inPhase(formatDuration(transition.condition.afterMs));
      break;
    case "instructor":
      text = words.instructor;
      break;
    default: {
      const unexpected: never = transition;
      return unexpected;
    }
  }
  return truncateText(text, MAX_LOCALIZED_TEXT_LENGTH);
}

/**
 * Builds the reason a transition holds in every language of `TEXT_LOCALES`, each
 * 1 to 200 characters: the action and its value for `monitor`, the tasks for `task`, the vital
 * by its name, the bound with its unit and the time it must hold for `patient`, the elapsed time for `time` and "started by the
 * instructor" for `instructor`. The reason is written to the run record as it is, so it reads in
 * the language of every viewer later.
 *
 * @param input - The scenario, the transition and what made it hold.
 * @returns The reason in every language, each cut with an ellipsis when it exceeds the limit.
 */
export function reasonOf(input: ReasonInput): CompleteLocalizedText {
  return { en: reasonIn("en", input), cs: reasonIn("cs", input), uk: reasonIn("uk", input) };
}
