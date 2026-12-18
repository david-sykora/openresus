import { ChecklistSchema } from "@openresus/protocol";
import type { Checklist } from "@openresus/protocol";

/**
 * A checklist of the ABCDE approach for the tests of the checklist and debriefing models: the
 * criteria of an adult ALS run in the five categories airway to exposure, with localized labels.
 * Tests only; no session uses it.
 */
export const ABCDE_TEST_CHECKLIST: Checklist = ChecklistSchema.parse({
  id: "scenario:test-abcde:v1",
  version: 1,
  title: { en: "Adult ALS (ABCDE)", cs: "ALS dospělý (ABCDE)", uk: "ALS у дорослих (ABCDE)" },
  categories: [
    { id: "airway", label: { en: "Airway", cs: "Dýchací cesty" } },
    { id: "breathing", label: { en: "Breathing", cs: "Dýchání" } },
    { id: "circulation", label: { en: "Circulation", cs: "Krevní oběh" } },
    { id: "disability", label: { en: "Disability", cs: "Neurologický stav" } },
    { id: "exposure", label: { en: "Exposure", cs: "Expozice" } },
  ],
  items: [
    {
      id: "head-tilt",
      category: "airway",
      label: { en: "Head tilt", cs: "Záklon hlavy", uk: "Закидання голови" },
    },
    {
      id: "airway-adjunct",
      category: "airway",
      label: {
        en: "Airway adjunct (oral / nasal)",
        cs: "Vzduchovod (ústní / nosní)",
        uk: "Повітровід (ротовий / носовий)",
      },
    },
    {
      id: "advanced-airway",
      category: "airway",
      label: {
        en: "Supraglottic airway / intubation",
        cs: "Supraglotická pomůcka / intubace",
        uk: "Надгортанний засіб / інтубація",
      },
      matcher: {
        entryType: "recordEvent",
        catalogueItemIds: ["supraglottic-airway", "intubation"],
      },
    },
    {
      id: "auscultation",
      category: "breathing",
      label: { en: "Auscultation", cs: "Auskultace", uk: "Аускультація" },
    },
    {
      id: "spo2-measured",
      category: "breathing",
      label: { en: "SpO2 measured", cs: "Saturace změřena", uk: "SpO2 виміряно" },
      matcher: {
        entryType: "setAttachment",
        payloadEquals: { attachment: "spo2Probe", value: true },
      },
    },
    {
      id: "ventilation",
      category: "breathing",
      label: { en: "Ventilation", cs: "Ventilace", uk: "Вентиляція" },
      matcher: { entryType: "recordEvent", catalogueItemIds: ["bag-mask-ventilation"] },
    },
    {
      id: "pulse-check",
      category: "circulation",
      label: { en: "Pulse check", cs: "Kontrola pulzu", uk: "Перевірка пульсу" },
      matcher: { entryType: "recordEvent", catalogueItemIds: ["pulse-check"] },
    },
    {
      id: "cpr-started",
      category: "circulation",
      label: { en: "CPR started", cs: "KPR zahájena", uk: "СЛР розпочато" },
      matcher: { entryType: "setFlags", payloadEquals: { "flags.cprInProgress": true } },
    },
    {
      id: "defibrillation",
      category: "circulation",
      label: { en: "Defibrillation", cs: "Defibrilace", uk: "Дефібриляція" },
      matcher: { entryType: "defibrillate", nth: 1 },
    },
    {
      id: "vascular-access",
      category: "circulation",
      label: { en: "IV / IO access", cs: "i.v./i.o. vstup", uk: "в/в / в/к доступ" },
      matcher: { entryType: "recordEvent", catalogueItemIds: ["iv-access", "io-access"] },
    },
    {
      id: "adrenaline",
      category: "circulation",
      label: { en: "Adrenaline", cs: "Adrenalin", uk: "Адреналін" },
      matcher: { entryType: "recordEvent", catalogueItemIds: ["adrenaline"] },
    },
    {
      id: "amiodarone-300",
      category: "circulation",
      label: { en: "Amiodarone 300 mg", cs: "Amiodaron 300 mg", uk: "Аміодарон 300 мг" },
      matcher: {
        entryType: "recordEvent",
        catalogueItemIds: ["amiodarone"],
        payloadEquals: { doseText: "300 mg" },
      },
    },
    {
      id: "gcs-avpu",
      category: "disability",
      label: { en: "GCS / AVPU", cs: "GCS / AVPU", uk: "GCS / AVPU" },
    },
    {
      id: "glycaemia",
      category: "disability",
      label: { en: "Blood glucose", cs: "Glykémie", uk: "Рівень глюкози в крові" },
    },
    {
      id: "pupils",
      category: "disability",
      label: { en: "Pupils", cs: "Zornice", uk: "Зіниці" },
    },
    {
      id: "full-body-exam",
      category: "exposure",
      label: { en: "Full body examination", cs: "Vyšetření celého těla", uk: "Огляд усього тіла" },
    },
    {
      id: "temperature-measured",
      category: "exposure",
      label: { en: "Temperature measured", cs: "Teplota změřena", uk: "Температуру виміряно" },
      matcher: {
        entryType: "setAttachment",
        payloadEquals: { attachment: "tempProbe", value: true },
      },
    },
  ],
});
