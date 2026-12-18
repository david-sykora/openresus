# Vision

The goal of OpenResus, the principles it is built on, what it will not be and what is in scope.

## Goal

OpenResus lets instructors run realistic resuscitation training with simulated
medical devices on ordinary screens (laptops, tablets, TVs). Trainees operate a
device that behaves like the real device class they will meet at work; the
instructor controls the patient and scenarios from a phone or laptop.

## Principles

1. **Realism by specification.** Device behaviour is specified requirement by
   requirement and verified by tests (`docs/devices/*/conformance.md`).
2. **Server owns the patient, devices own themselves.** Clear authority, no
   duplicated state (ADR 0004).
3. **Identical on every screen.** Fixed stage rendering (ADR 0003).
4. **Extensible.** New devices are plugins (`docs/architecture/device-sdk.md`);
   new languages are catalogues; scenarios are data.
5. **Maintainable open source.** Strict standards, small reviewed changes, GPL-3.0-only.

## Non-goals

- Not a medical device; never for patient care.
- No hardware manikin integration (possible later through the protocol).
- No standalone offline device mode; every use is a session.
- No manufacturer names, logos or trademarks.

## Scope

What OpenResus has today.

- Server: sessions with instructor tokens, the patient model, the rhythm
  catalogue with presets and acute coronary syndrome patterns, the scenario
  engine and the append-only run record.
- Web: the landing page, the session setup, the instructor control panel and the
  device host, in English, Czech and Ukrainian, with a light and a dark theme.
- Device: MonitorL15 with monitoring (ECG, SpO2, EtCO2, NIBP), AED, manual
  defibrillation, synchronised cardioversion, pacing, metronome, area menus,
  setup profiles, the 12-lead ECG and its transmission.
- Device: MonitorC3, a monitor/defibrillator with the same functions, keyed
  with a jog dial and softkeys.
- Device: MonitorB8, a bedside patient monitor without therapy, operated by touch and a rotary
  knob: monitoring (ECG, SpO2, NIBP, CO2, temperature), the 12-lead ECG and a full alarm system.
- Device: MonitorD3, a compact monitor/defibrillator with a 7-inch screen, a mode knob and three
  soft keys: monitoring (ECG, SpO2, NIBP, CO2), manual defibrillation, synchronised cardioversion,
  AED, pacing and a full alarm system; no 12-lead ECG.
- Device: MonitorG1, a generic monitor/defibrillator of our own: one
  simple touch screen with no housing, drawn on a landscape and a portrait stage (ECG, SpO2, CO2,
  NIBP on demand, manual defibrillation with SYNC, demand pacing); silent, no alarms, no 12-lead
  ECG and no AED analysis.
- Scenarios: 26 built-in scenarios, each the story of one patient in phases with
  the team's tasks as the evaluation.

What OpenResus does not have is collected in [`ideas.md`](ideas.md). The largest part is the alarm
system of MonitorL15 and MonitorC3: these two devices behave as with the alarms off. MonitorB8 and
MonitorD3 have their own alarm system, MonitorG1 has none.

Later: more device functions, a syringe pump, a ventilator, a visual scenario editor
([`ideas.md`](ideas.md)).
