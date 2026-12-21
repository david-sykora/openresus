/**
 * What the schema cannot say about a field and the validator or the engine decides: which ids must
 * exist, what a unit is, what the engine does with the value. The key is the title of the table (the
 * title of the union for the members of one) and the field; a test fails for a key that names no
 * field of the schema, so a renamed field cannot leave a note behind.
 */
export const FIELD_NOTES: Readonly<Record<string, string>> = {
  "Top level.id":
    "the import ignores it and gives the scenario its own id, so an uploaded file may leave it out",
  "Top level.version": "raise it when a phase, a task or a transition is added, removed or moved",
  "Top level.category": "the filter of the list of scenarios",
  "Top level.clock": "the name of the scenario clock, for example `since the collapse`",
  "Top level.transitionMode":
    "`auto` starts a transition that holds after a few seconds unless the instructor cancels it, `ask` waits for the instructor to confirm it",
  "Top level.estimatedMinutes": "shown in the list of scenarios",
  "Top level.keyTasks": "ids of tasks of the scenario; the debriefing shows them as tiles",
  "Top level.phases":
    "the first phase is where the scenario starts; a phase without transitions ends it",
  "Patient.ageYears": "decimals are allowed for infants",
  "Patient.weightKg": "the energy of a `minEnergyJPerKg` matcher is multiplied by it",
  "Phase.id": "unique among the phases and the extra-task groups",
  "Phase.deterioration": "marks a phase of a branch in which the patient gets worse (shown red)",
  "Phase.findings": "checked, but not shown anywhere yet",
  "Phase patient.rhythmId": "one of the rhythm ids below",
  "Phase patient.rateBpm": "beats per minute; the default rate of the rhythm when left out",
  "Phase patient.vitals":
    "the vitals the phase sets; the vitals it leaves out come from the rhythm, or from `hemodynamics` when that is set",
  "Phase patient.hemodynamics": "also sets the vitals of a stable or an unstable patient",
  "Phase patient.pacedVitals": "the vitals the patient has while pacing captures the heart",
  "Task.id": "unique among all tasks of the scenario",
  "Task.auto": "ticks the task by itself when the action happens",
  "Task.note":
    "a second line under the label, for example what the action should change in the patient",
  "Task.deadlineMs": "milliseconds from the entry of the phase; a task met later is late",
  "Extra-task group.id": "unique among the phases and the extra-task groups",
  "Extra task.id": "unique among all tasks of the scenario",
  "Extra task.auto": "ticks the task by itself when the action happens",
  "Transition.to": "the id of a later phase of the file, never the phase itself or an earlier one",
  "Transition.deterioration": "marks a transition after which the patient gets worse (shown red)",
  "Task condition.tasks":
    "`all` is every task of the phase; otherwise ids of tasks of the scenario",
  "Task condition.needs": "ids of tasks of the scenario that must also be met, in any phase",
  "Patient condition.vital": "one of the vitals below",
  "Patient condition.below": "the vital is below this value (use this or `above`)",
  "Patient condition.above": "the vital is above this value (use this or `below`)",
  "Patient condition.forMs": "milliseconds the vital stays beyond the bound",
  "Time condition.afterMs": "milliseconds from the entry of the phase",
  "Matcher.minEnergyJ": "joules; the shock must have at least this energy",
  "Matcher.minEnergyJPerKg":
    "joules per kilogram of `patient.weightKg`; the shock must have at least this energy",
  "Matcher.synchronized": "`true` for a synchronised shock, `false` for an unsynchronised one",
  "Matcher.on": "`true` when Sync is switched on, `false` when it is switched off",
  "Text.en":
    "an uploaded file may leave it out when it has `cs` or `uk`; the import then copies one of them",
  "Vitals.hr": "heart rate, beats per minute",
  "Vitals.spo2": "peripheral oxygen saturation, percent",
  "Vitals.systolic": "systolic blood pressure, mmHg",
  "Vitals.diastolic": "diastolic blood pressure, mmHg",
  "Vitals.mean": "mean arterial pressure, mmHg",
  "Vitals.etco2": "end-tidal CO2, mmHg",
  "Vitals.rr": "respiratory rate, breaths per minute",
  "Vitals.temperatureC": "body temperature, degrees Celsius",
  "Vitals.perfusionIndex": "perfusion index of the pulse oximeter, percent",
  "Vitals.cohb": "carboxyhaemoglobin, percent",
  "Vitals.methb": "methaemoglobin, percent",
  "Paced vitals.systolic": "systolic blood pressure, mmHg",
  "Paced vitals.diastolic": "diastolic blood pressure, mmHg",
  "Paced vitals.spo2": "peripheral oxygen saturation, percent",
};
