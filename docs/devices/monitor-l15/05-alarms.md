# 05 Alarms

**Deferred.** The alarm system is postponed; it is not
in 1.0 (see [`docs/ideas.md`](../../ideas.md)). The device behaves as with
alarms off (L15-ALM-001, factory default): each active vital area shows the
bell with a red cross (L15-SCR-021); there are no limits, no inverse video and
no alarm tones, and the ALARMS button has no effect except on the COHb and
MetHb advisory (L15-SPO-009). Every requirement in this file is `deferred` in
the conformance matrix.

## Enabling and disabling

| ID          | Behaviour                                                                                                                                            |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| L15-ALM-001 | Alarms are off at power on unless the setup profile enables them (factory: off).                                                                     |
| L15-ALM-002 | When alarms are off, pressing ALARMS enables them with **default limits** (L15-ALM-020 to L15-ALM-026) and opens the alarms menu.                    |
| L15-ALM-003 | Once enabled, alarms can only be disabled by turning the device off (power loss < 30 s keeps them, L15-PWR-009).                                     |
| L15-ALM-004 | When alarms are enabled (by setup or by user), the limits appear for 10 s next to each active vital (duration: OQ-030).                              |
| L15-ALM-005 | The bell icon shows the alarm state: alarms off = the bell with a red cross (L15-SCR-021); the bells for enabled and for silenced alarms are OQ-389. |

## Alarms menu

```
Alarms
  Quick Set
  Limits       Wide | Narrow        (default Wide)
  Silence      2 | 5 | 10 | 15 min
  VF/VT Alarm  Off | On
```

| ID          | Behaviour                                                                                                                                                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| L15-ALM-010 | QUICK SET sets high/low limits for every **active** vital from its current value using the offsets below and the current Wide/Narrow choice; inactive vitals keep default limits. Limits are clamped to the limit range of each parameter. |
| L15-ALM-011 | LIMITS switches Wide/Narrow; the new offsets apply at the next QUICK SET (OQ-031: whether changing LIMITS re-applies immediately).                                                                                                         |
| L15-ALM-012 | SILENCE silences audible patient alarms for 2, 5, 10 or 15 minutes and shows this state in the message area. Violated vitals still flash and show the message. Silence does **not** silence the VF/VT alarm.                               |
| L15-ALM-013 | Silence reminder: silence of 2 min -> two-beep alert tone once after 60 s; silence longer than 2 min -> alert tone every 2.5 min.                                                                                                          |
| L15-ALM-014 | Pressing ALARMS while an alarm is sounding silences it for 2 minutes (reminder after 60 s) instead of opening the menu.                                                                                                                    |
| L15-ALM-015 | VF/VT ALARM on: continuous VF/VT surveillance in Manual mode. Indicator above channel 1; red X across the indicator when silenced or suspended. Channel 1 is limited to `PADDLES` or `II` while on (LEAD offers only these).               |
| L15-ALM-016 | VF/VT alarm is suspended while the metronome is active, the pacer is on, or the defibrillator is charging or charged.                                                                                                                      |
| L15-ALM-017 | VF/VT detected (shockable decision by the shock advisory classifier on the current rhythm, see 06-aed): priority 1 tone and a message that asks to check the patient.                                                                      |

## Default limits and Quick Set offsets

Each vital has default limits, an allowed range for each limit and Quick Set offsets that depend
on the current value and on the Wide or Narrow choice. The values are not part of this
specification while the alarm system is deferred; they are taken up with it.

| ID          | Behaviour                                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------ |
| L15-ALM-020 | Heart rate and pulse rate: default limits, allowed ranges and Quick Set offsets by band of the current rate. |
| L15-ALM-021 | SpO2: default limits, allowed ranges and one pair of Quick Set offsets.                                      |
| L15-ALM-022 | Blood pressure (NIBP and arterial IP): systolic and diastolic limits and Quick Set offsets by band.          |
| L15-ALM-023 | Capnography: EtCO2, inspired CO2 and RR limits and Quick Set offsets.                                        |
| L15-ALM-024 | No breath for 30 s: the apnea message (`alarmNoBreath`), priority 2 (L15-CO2-004).                           |
| L15-ALM-025 | Invasive pressures by label (ART, P1, P2, PA, CVP, ICP, LAP): limits and Quick Set offsets (OQ-032).         |
| L15-ALM-026 | Temperature: default limits, allowed range and Quick Set offsets.                                            |

## Priorities and annunciation

| ID          | Priority | Conditions                                                                                    | Tone                                                                                                |
| ----------- | -------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| L15-ALM-030 | 1        | VF/VT detected                                                                                | 440 Hz / 880 Hz alternating, 50 % duty, 4 Hz alternation; volume not adjustable                     |
| L15-ALM-031 | 2        | Any vital outside limits; no breath                                                           | Continuous 698 Hz                                                                                   |
| L15-ALM-032 | 3        | ECG leads off; battery low; battery very low (followed by REPLACE BATTERY); service condition | 3 x (1046 Hz 100 ms) with 150 ms gaps, then 200 ms silence. Single (once) or repeating (every 20 s) |
| L15-ALM-033 | 4        | QRS beep, volume setting feedback                                                             | 1397 Hz 100 ms                                                                                      |
| L15-ALM-034 | Alert    | Before voice prompts and to draw attention                                                    | 1000 Hz 100 ms, 100 ms silence, 1000 Hz 100 ms, 140 ms silence                                      |

| ID          | Rule                                                                                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| L15-ALM-040 | Annunciation starts within 1 s of the violation.                                                                                                                                           |
| L15-ALM-041 | Visual: the violated vital flashes in inverse video and a message names the vital and the violated limit (wording: OQ-033). Visuals persist until the condition ends, even while silenced. |
| L15-ALM-042 | Only the highest active priority tone sounds.                                                                                                                                              |
| L15-ALM-043 | The metronome suppresses alarm tones while it is running (visuals remain).                                                                                                                 |
| L15-ALM-044 | Alarm volume 1-10 (setup / options). Volume never reaches zero. Priority 1 ignores volume.                                                                                                 |
| L15-ALM-045 | Leads-off with priority 3 repeating tone continues until resolved (see L15-ECG-005).                                                                                                       |
| L15-ALM-046 | All Quick Set alarms (priority 2) have equal priority among themselves.                                                                                                                    |
| L15-ALM-047 | Every alarm start and alarm on/off is logged as an event (see 11-events-options-reports).                                                                                                  |
