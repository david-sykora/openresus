# 0017 ECG pathology is a patient property, independent of the rhythm

Status: accepted

## Context

ST elevation was first planned as three new catalogue rhythms (`stemi-anterior`, `stemi-inferior`,
`stemi-lateral`) with one injury current and one scalar. The 12-lead view needs
more:

- fifteen patterns (STEMI by territory, STEMI equivalents, NSTE-ACS);
- stages of the infarction;
- a pattern that stays when the rhythm changes (ventricular fibrillation and return of
  circulation, atrial fibrillation in an infarction).

The rhythm descriptor carries generator parameters as a flat record, and ADR 0004 gives the server
the authority over the patient.

## Decision

1. The patient snapshot carries a typed field `ecgPathology` (protocol): preset id, ST
   value in mm in the preset's reference lead, stage (STEMI presets), the session time of the last
   change and the previous value. It is changed only by the instructor command `setEcgPathology`,
   and a rhythm change does not reset it.
2. The waveform engine applies the pathology as layers on top of a beat (ST, chest correction, T,
   Q/R), only to beats conducted from the atria (`normal`, `junctional`, `flutter-conducted`
   templates). Absent or `none`, the layers add exactly zero.
3. The clinical content (vectors, corrections, targets, stages) is data:
   `packages/waveforms/src/ecg/acs/preset-targets.json`, reviewed against the sources in
   `docs/architecture/twelve-lead.md` and kept in one file. Protocol keeps the ids, the
   ranges and the defaults the control panel needs.
4. A change takes effect at the next beat; the beat in progress finishes with the previous value
   (no ramp).

## Consequences

- Both monitors show the pathology on every lead without device-specific code; the three device
  call sites of `sampleEcg` pass the field.
- The catalogue keeps its rhythms; no STEMI rhythms are added.
- The run record gets one row per change; the debriefing formats it.

## Notes

**Note (1.0).** The scenario engine (ADR 0014) has no effect for `setEcgPathology`, so a scenario
phase cannot set the pattern. In 1.0 only the instructor sets the pattern, in the patient view (the
Myocardial ischemia card, one of the 15 acute coronary syndrome presets). The scenario `acs-stemi`
relies on that: the note of its task `twelve-lead` asks the instructor to set STEMI inferior – RCA
at the start. A scenario field `ecgPathology` is listed in `docs/ideas.md`.

**Note (1.0).** The cleanup of protocol version 22 does not change this decision:
`setEcgPathology` and its run-record entry stay.
