import type { TranslationKey, Translator } from "@openresus/i18n";
import { resolveLocalizedText } from "@openresus/protocol";
import type { ChecklistItem, TextLocale } from "@openresus/protocol";

/** Translates one key. */
type Translate = Translator["t"];

/** Names of the rhythms `GET /api/rhythms` can point at. */
const RHYTHM_LABELS = [
  "physiology.rhythm.sinus",
  "physiology.rhythm.sinusBradycardia",
  "physiology.rhythm.sinusTachycardia",
  "physiology.rhythm.atrialFibrillation",
  "physiology.rhythm.atrialFlutter",
  "physiology.rhythm.svt",
  "physiology.rhythm.junctional",
  "physiology.rhythm.vtPulse",
  "physiology.rhythm.vtPulseless",
  "physiology.rhythm.polymorphicVt",
  "physiology.rhythm.vf",
  "physiology.rhythm.vfCoarse",
  "physiology.rhythm.vfFine",
  "physiology.rhythm.bundleBranchBlock",
  "physiology.rhythm.rightBundleBranchBlock",
  "physiology.rhythm.avBlock1",
  "physiology.rhythm.avBlock2Mobitz1",
  "physiology.rhythm.avBlock2Mobitz2",
  "physiology.rhythm.avBlock3",
  "physiology.rhythm.asystole",
  "physiology.rhythm.pea",
  "physiology.rhythm.idioventricular",
  "physiology.rhythm.paced",
] as const satisfies readonly TranslationKey[];

/** Names of the built-in event catalogue. */
const EVENT_LABELS = [
  "controlPanel.events.item.adrenaline",
  "controlPanel.events.item.amiodarone",
  "controlPanel.events.item.magnesiumSulfate",
  "controlPanel.events.item.crystalloid",
  "controlPanel.events.item.lidocaine",
  "controlPanel.events.item.atropine",
  "controlPanel.events.item.calciumChloride",
  "controlPanel.events.item.sodiumBicarbonate",
  "controlPanel.events.item.otherDrug",
  "controlPanel.events.item.emsCalled",
  "controlPanel.events.item.emsArrived",
  "controlPanel.events.item.hemsCalled",
  "controlPanel.events.item.hemsArrived",
  "controlPanel.events.item.resusTeamCalled",
  "controlPanel.events.item.supraglotticAirway",
  "controlPanel.events.item.intubation",
  "controlPanel.events.item.bagMaskVentilation",
  "controlPanel.events.item.ivAccess",
  "controlPanel.events.item.ioAccess",
  "controlPanel.events.item.rosc",
  "controlPanel.events.item.rhythmCheck",
  "controlPanel.events.item.pulseCheck",
  "controlPanel.events.item.cprEnded",
] as const satisfies readonly TranslationKey[];

function keyOf<TKey extends TranslationKey>(
  labels: readonly TKey[],
  labelKey: string | undefined,
): TKey | undefined {
  return labels.find((item) => item === labelKey);
}

/** The rhythm name for a catalogue label key, when this panel knows it. */
export function rhythmName(t: Translate, labelKey: string): string | undefined {
  const key = keyOf(RHYTHM_LABELS, labelKey);
  return key === undefined ? undefined : t(key);
}

/** The event name for a catalogue label key, when this panel knows it. */
export function eventName(t: Translate, labelKey: string): string | undefined {
  const key = keyOf(EVENT_LABELS, labelKey);
  return key === undefined ? undefined : t(key);
}

/**
 * The name of a criterion of a checklist: its label in the language of the viewer (a compiled
 * scenario), else its id.
 *
 * @param item - The criterion.
 * @param locale - The language of the viewer.
 * @returns The name to show.
 */
export function checklistItemLabel(item: ChecklistItem, locale: TextLocale): string {
  return resolveLocalizedText(item.label, locale);
}
