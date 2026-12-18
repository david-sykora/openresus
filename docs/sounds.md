# Sounds

The manifest of every sound of the four modelled monitors that make sound. The fifth
monitor, MonitorG1, is silent and has a [section of its own](#monitorg1). Each sound has a status,
and only sounds marked `verified` are heard (L15-SND-012, C3-SND-024, B8-SND-002, D3-SND-002).

Each device repeats the ids and statuses of this file in a typed table (`SOUND_STATUS`), and a test
per device compares the two, so the manifest and the code cannot drift:

- `devices/monitor-l15/src/sound/sound-status.ts`
- `devices/monitor-c3/src/sound/sound-status.ts`
- `devices/monitor-b8/src/sound/sound-status.ts`
- `devices/monitor-d3/src/sound/sound-status.ts`

To change what plays, change the status here and in the typed table in the same commit.

| Status        | Meaning                                                                                                                                              |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verified`    | The form of the sound is settled and, for a voice prompt, its file is listed in [`assets.md`](assets.md). The sound is played.                       |
| `placeholder` | A generated stand-in without speech. It is silent: the prompt keeps its place, its timing and its text, and plays nothing. No sound has this status. |
| `unsure`      | The form of the sound is an open question, or its file is missing. It is silent.                                                                     |

A sound that is not `verified` is silent for its catalogued length. A voice prompt still occupies
its slot in the voice channel (MonitorL15) or the voice queue (MonitorC3), and a tone leaves the
statecharts unchanged, so the timings of the AED flow, the metronome periods and every test of
behaviour do not move. The alert tone before a MonitorL15 prompt is a sound of its own
(`tone-alert`) and follows its own status.

Columns of the tables below:

- `Id`: the id of the code.
- `Kind`: `voice` or `tone`.
- `Triggered by`: the trigger and the spec IDs.
- `Length`: the length of the file (`-` for a tone, which the code synthesises).
- `File`: the asset in `devices/<id>/assets/sounds/` (`-` for a synthesised tone).

## MonitorL15

### Sounds in the code

| Id                               | Kind  | Triggered by                                                                           | Length | Status     | File                                 |
| -------------------------------- | ----- | -------------------------------------------------------------------------------------- | ------ | ---------- | ------------------------------------ |
| `voice-push-analyze`             | voice | once on entry to the AED mode, then every 20 s (L15-AED-012)                           | 0.95 s | `verified` | `voice-push-analyze.mp3`             |
| `voice-analyzing`                | voice | analysis start (L15-AED-013)                                                           | 1.71 s | `verified` | `voice-analyzing-stand-clear.mp3`    |
| `voice-motion`                   | voice | motion prompt (L15-AED-014)                                                            | 2.01 s | `verified` | `voice-motion-detected.mp3`          |
| `voice-shock-advised`            | voice | shock advised (L15-AED-016)                                                            | 0.98 s | `verified` | `voice-shock-advised.mp3`            |
| `voice-stand-clear-shock`        | voice | after `voice-shock-advised`, then `tone-charged` (L15-AED-017)                         | 1.79 s | `verified` | `voice-stand-clear-push-shock.mp3`   |
| `voice-no-shock-advised`         | voice | no shock advised (L15-AED-021)                                                         | 1.20 s | `verified` | `voice-no-shock-advised.mp3`         |
| `voice-start-cpr`                | voice | once per CPR interval (L15-AED-020)                                                    | 1.13 s | `verified` | `voice-start-cpr.mp3`                |
| `voice-connect-electrodes`       | voice | on entry, every 15 s (L15-AED-010)                                                     | 1.18 s | `verified` | `voice-connect-electrodes.mp3`       |
| `voice-ventilate`                | voice | once per compression cycle, two ventilations (L15-CPR-003)                             | 1.96 s | `verified` | `voice-ventilate.mp3`                |
| `voice-ventilate-once`           | voice | once per compression cycle, one ventilation (L15-CPR-003)                              | 1.42 s | `verified` | `voice-ventilate-once.mp3`           |
| `voice-replace-battery`          | voice | both batteries below 5 % (L15-PWR-021, OQ-010)                                         | 1.01 s | `verified` | `voice-replace-battery.mp3`          |
| `voice-check-pulse`              | voice | with the pulse check prompt (L15-AED-053)                                              | 0.97 s | `verified` | `voice-check-pulse.mp3`              |
| `voice-if-no-pulse-start-cpr`    | voice | with the pulse check prompt (L15-AED-053)                                              | 1.93 s | `verified` | `voice-if-no-pulse-start-cpr.mp3`    |
| `voice-if-no-pulse-push-analyze` | voice | with the pulse check prompt (L15-AED-053)                                              | 1.69 s | `verified` | `voice-if-no-pulse-push-analyze.mp3` |
| `voice-witnessed-arrest`         | voice | with the witnessed-arrest prompt (L15-AED-050, L15-AED-051)                            | 2.25 s | `verified` | `voice-witnessed-arrest.mp3`         |
| `voice-enter-manual-mode`        | voice | not played (L15-AED-062, OQ-281)                                                       | 1.19 s | `verified` | `voice-enter-manual-mode.mp3`        |
| `tone-power-on`                  | tone  | when the status bar appears at the end of the start-up (L15-PWR-001, L15-PWR-042)      | -      | `verified` | -                                    |
| `tone-charging`                  | tone  | from charge start to charge complete (L15-MAN-010, L15-SND-001)                        | -      | `verified` | -                                    |
| `tone-charged`                   | tone  | from charge complete until shock or disarm (L15-MAN-014, L15-AED-017)                  | -      | `verified` | -                                    |
| `tone-alert`                     | tone  | before every voice prompt, and for a refused action (L15-SND-002)                      | -      | `verified` | -                                    |
| `tone-qrs`                       | tone  | per detected QRS when the QRS volume is above 0 (L15-ECG-008)                          | -      | `verified` | -                                    |
| `tone-spo2-pulse`                | tone  | per pulse when the SpO2 tone is on (L15-SPO-008, OQ-020)                               | -      | `unsure`   | -                                    |
| `tone-metronome-tock`            | tone  | every 600 ms while the metronome runs (L15-CPR-001)                                    | 0.08 s | `verified` | `metronome-tock.mp3`                 |
| `tone-priority1`                 | tone  | continuous while a priority 1 alarm is active (L15-ALM-030); not played (deferred)     | -      | `verified` | -                                    |
| `tone-priority2`                 | tone  | continuous while a priority 2 alarm is active (L15-ALM-031); not played (deferred)     | -      | `verified` | -                                    |
| `tone-priority3`                 | tone  | pacing with the pads off, once and every 30 s (L15-PAC-020); the alarm use is deferred | -      | `verified` | -                                    |
| `tone-apnea-onset`               | tone  | start of the apnea alarm (L15-ALM-024, OQ-166); not played (deferred)                  | -      | `verified` | -                                    |

## MonitorC3

### Sounds in the code

| Id                             | Kind  | Triggered by                                                                                 | Length | Status     | File                               |
| ------------------------------ | ----- | -------------------------------------------------------------------------------------------- | ------ | ---------- | ---------------------------------- |
| `voice-press-analyse`          | voice | 0.5 s after a state that shows `Press Analyse` (C3-AED-006, C3-AED-056)                      | 1.36 s | `verified` | `voice-press-analyse.mp3`          |
| `voice-do-not-touch-analysing` | voice | analysis start (C3-AED-033, C3-AED-034, C3-AED-059)                                          | 3.41 s | `verified` | `voice-do-not-touch-analysing.mp3` |
| `voice-deliver-shock`          | voice | 0.5 s after `Deliver shock` appears (C3-AED-046, C3-AED-047)                                 | 1.27 s | `verified` | `voice-deliver-shock.mp3`          |
| `voice-shock-performed`        | voice | 0.5 s after the energy is delivered (C3-AED-050)                                             | 1.49 s | `verified` | `voice-shock-performed.mp3`        |
| `voice-perform-cpr`            | voice | with the change to `Perform CPR` (C3-AED-050, C3-AED-052, C3-AED-055)                        | 1.82 s | `verified` | `voice-perform-cpr.mp3`            |
| `voice-shock-not-recommended`  | voice | 0.5 s after a non-shockable decision (C3-AED-055, OQ-655)                                    | 1.88 s | `verified` | `voice-shock-not-recommended.mp3`  |
| `voice-assess-heart-rhythm`    | voice | manual mode: with each interval reminder (C3-MAN-048, OQ-683)                                | 1.85 s | `verified` | `voice-assess-heart-rhythm.mp3`    |
| `tone-ready`                   | tone  | from charge complete until the energy is delivered (C3-SND-002)                              | -      | `verified` | -                                  |
| `tone-charging`                | tone  | from charge start to charge complete, when enabled (C3-SND-003, OQ-784)                      | -      | `verified` | -                                  |
| `tone-metronome`               | tone  | one per compression (C3-SND-008, OQ-785)                                                     | -      | `verified` | -                                  |
| `tone-metronome-high`          | tone  | the last five compressions before a ventilation phase (C3-SND-008)                           | -      | `verified` | -                                  |
| `tone-ventilation`             | tone  | two per ventilation phase (C3-SND-009)                                                       | -      | `verified` | -                                  |
| `tone-qrs`                     | tone  | per detected QRS complex or pleth pulse (C3-SND-006, OQ-588)                                 | -      | `verified` | -                                  |
| `tone-startup`                 | tone  | once per switch-on, 1.4 s after the home screen (C3-SND-005, C3-PWR-017, C3-PWR-095, OQ-544) | -      | `unsure`   | -                                  |

`tone-startup` is `unsure` and therefore silent in 1.0 (C3-SND-024). The machine plans it once per
switch-on, 1.4 s after the home screen (at once with the instant start), and the sound engine
sends nothing to the audio service. It sounds once its status is `verified` (OQ-544).

### Deferred and unused (no id in the code)

Not played (deferred): these tones have no id in the code and are never played in version 1.

| Id                  | Kind | Triggered by                                                         | Length | Status     | File |
| ------------------- | ---- | -------------------------------------------------------------------- | ------ | ---------- | ---- |
| `tone-key`          | tone | unused, no key tone in version 1 (C3-SND-004); not played (deferred) | -      | `verified` | -    |
| `tone-alarm-high`   | tone | alarm system (C3-SND-014); not played (deferred)                     | -      | `verified` | -    |
| `tone-alarm-medium` | tone | alarm system (C3-SND-014); not played (deferred)                     | -      | `verified` | -    |
| `tone-alarm-low`    | tone | alarm system (C3-SND-014); not played (deferred)                     | -      | `verified` | -    |
| `tone-reminder`     | tone | alarm system (C3-SND-014); not played (deferred)                     | -      | `verified` | -    |

## MonitorB8

### Sounds in the code

The ten tones of `docs/devices/monitor-b8/12-messages-and-sounds.md` ("Tones"); every tone is
synthesised, so the column File is `-`. A tone that is not `verified` is planned by the machine and
sends nothing to the audio service (B8-SND-002).

| Id                    | Kind | Triggered by                                                                                                     | Length | Status     | File |
| --------------------- | ---- | ---------------------------------------------------------------------------------------------------------------- | ------ | ---------- | ---- |
| `tone-alarm-high`     | tone | continuous while a high-priority alarm is the highest audible one (B8-SND-005)                                   | -      | `verified` | -    |
| `tone-alarm-medium`   | tone | continuous while a medium-priority alarm is the highest audible one (B8-SND-005)                                 | -      | `verified` | -    |
| `tone-alarm-low`      | tone | one pass at a low-priority onset, every 25 s with `alarms.lowToneRepeat` (B8-SND-006)                            | -      | `verified` | -    |
| `tone-alarm-reminder` | tone | one pass per reminder trigger of the audio-off groups (B8-SND-009)                                               | -      | `unsure`   | -    |
| `tone-beat`           | tone | each QRS while ECG 1 is valid and the beat source is the ECG, at `ecg.beatVolume` (B8-ECG-031)                   | -      | `unsure`   | -    |
| `tone-pulse`          | tone | each pleth pulse while SpO2 has a value and the beat source is the pleth, pitch by SpO2 (B8-ECG-031, B8-SND-011) | -      | `unsure`   | -    |
| `tone-nibp-done`      | tone | each NIBP result (manual, cycled, STAT) and each volume change in the menu (B8-NBP-029, B8-SND-014)              | -      | `verified` | -    |
| `tone-startup`        | tone | once when the normal screen appears after a switch-on or restart (B8-PWR-015, B8-SND-016)                        | -      | `unsure`   | -    |
| `tone-power-fail`     | tone | continuous during the power-fail alarm (B8-PWR-043, B8-SND-017)                                                  | -      | `unsure`   | -    |
| `tone-touch`          | tone | once at a touch or knob press with an effect, at `sounds.touchVolume` (B8-SND-015)                               | -      | `unsure`   | -    |

## MonitorD3

### Sounds in the code

The twelve tones and the eleven voice prompts of `docs/devices/monitor-d3/12-messages-and-sounds.md`
("Tones", "Voice prompts"). Every tone is synthesised, so the column File is `-`. No voice file
exists: every voice prompt is `unsure`, silent and occupies its slot in the voice queue
(D3-SND-025, D3-SND-026), and its text is shown on the screen by the owning state. A sound that is
not `verified` is planned by the machine and sends nothing to the audio service (D3-SND-002).

| Id                      | Kind  | Triggered by                                                                                                                                                                                                  | Length | Status     | File |
| ----------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---------- | ---- |
| `tone-key`              | tone  | each key, soft key or knob input with an effect, at `sounds.keyVolume` (D3-CTL-025)                                                                                                                           | -      | `verified` | -    |
| `tone-startup`          | tone  | once when the main screen appears at a switch-on or restart (D3-SND-005)                                                                                                                                      | -      | `verified` | -    |
| `tone-charging`         | tone  | from charge start to charge complete, at `manual.chargeToneVolume`, its sweep as long as the charge time of the energy (D3-SND-006, D3-MAN-030)                                                               | -      | `verified` | -    |
| `tone-charge-done`      | tone  | from charge complete until the energy is delivered or removed, at `manual.chargeToneVolume` (D3-SND-007, D3-MAN-033)                                                                                          | -      | `verified` | -    |
| `tone-alarm-high`       | tone  | continuous while a high-priority alarm is the highest audible one (D3-SND-009)                                                                                                                                | -      | `verified` | -    |
| `tone-alarm-medium`     | tone  | continuous while a medium-priority alarm is the highest audible one (D3-SND-009)                                                                                                                              | -      | `verified` | -    |
| `tone-alarm-low`        | tone  | continuous while a low-priority alarm is the highest audible one (D3-SND-009)                                                                                                                                 | -      | `verified` | -    |
| `tone-alarm-reminder`   | tone  | one pass per reminder trigger while alarms or audio are off (D3-SND-013)                                                                                                                                      | -      | `unsure`   | -    |
| `tone-qrs`              | tone  | each QRS that drives the HR (valid ECG1) while `QRS Volume` is above 0 and the HR alarm is on or the HR and PR alarms are both off, never in AED mode, at the QRS volume (D3-SND-014, D3-ECG-071, D3-ECG-074) | -      | `verified` | -    |
| `tone-pulse`            | tone  | each pleth pulse while `QRS Volume` is above 0, the PR alarm is on, the HR alarm is off and SpO2 has a value, never in AED mode, pitch by the displayed SpO2 (D3-SND-015, D3-ECG-072, OQ-2431)                | -      | `unsure`   | -    |
| `tone-nibp-done`        | tone  | each NIBP result (manual, interval or STAT), once, at the key volume; not at a stop, a failure or a pulseless snapshot (D3-NBP-028, D3-SND-016)                                                               | -      | `unsure`   | -    |
| `tone-metronome`        | tone  | each compression beat of the CPR metronome, every 545 ms from its start 3.0 s into the AED CPR status (06 AE30), at the current voice volume (D3-SND-017, D3-AED-084, D3-CPR-003)                             | -      | `verified` | -    |
| `voice-connect-cable`   | voice | entry into `aed.connectCable`, then every voice prompt interval while it lasts (06 AE02, AE05, AE07, AE08)                                                                                                    | -      | `unsure`   | -    |
| `voice-apply-pads`      | voice | entry into `aed.applyPads`, then every voice prompt interval while it lasts (06 AE03, AE05, AE07, AE08)                                                                                                       | -      | `unsure`   | -    |
| `voice-analyzing`       | voice | start of each AED analysis (06 `analysis.start`)                                                                                                                                                              | -      | `unsure`   | -    |
| `voice-shock-advised`   | voice | shockable decision, 6.0 s into the analysis; charging starts 2.6 s later (06 AE10)                                                                                                                            | -      | `unsure`   | -    |
| `voice-press-shock`     | voice | charge done in AED mode, with `aed.charged` (06 AE15)                                                                                                                                                         | -      | `unsure`   | -    |
| `voice-shock-delivered` | voice | 0.3 s after a shock delivered in AED mode (06 AE20)                                                                                                                                                           | -      | `unsure`   | -    |
| `voice-no-shock`        | voice | non-shockable decision with the NSA action CPR, `aed.noShock` (06 AE11)                                                                                                                                       | -      | `unsure`   | -    |
| `voice-paused-cpr`      | voice | start of the AED CPR status, also the initial CPR (06 `cpr.start`)                                                                                                                                            | -      | `unsure`   | -    |
| `voice-nsa-monitor`     | voice | non-shockable decision with the NSA action monitoring, then every voice prompt interval (06 AE12, AE28)                                                                                                       | -      | `unsure`   | -    |
| `voice-impedance-high`  | voice | a shock refused for impedance in AED mode, `aed.impedanceHigh` (06 AE21)                                                                                                                                      | -      | `unsure`   | -    |
| `voice-ventilate`       | voice | queued at the start of each ventilation pause of the CPR metronome in a ratio mode, silent (07, D3-CPR-005)                                                                                                   | -      | `unsure`   | -    |

## MonitorG1

MonitorG1 is silent (G1-ECG-010):

- It plays no tone and no voice prompt, and has no alarm, no key click and no start-up sound.
- It has no sound files and no voice files in `devices/monitor-g1/assets/`.
- The device never calls the audio service of the host. It has no `SOUND_STATUS` table and no tone
  table, because there is nothing to tie to this file. A test of the device (`runtime.test.ts`,
  "the device never calls the audio service") fails when it does.

Tones and alarms are ideas for later (`docs/ideas.md`) and open questions of the specification
(`docs/devices/monitor-g1/`). If the device gets sounds, this section gets its
`Sounds in the code` table in the same commit as the code.

## Recordings to deliver

Every sound that is not `verified` is listed here. When one is settled, the row above gets
`verified` and the typed table follows. The eleven voice prompts of MonitorD3 have no file. A
file may be replaced under the same name without code changes only by one that may be
published under the repository licence and is listed in [`docs/assets.md`](assets.md).

### MonitorL15

| Id                | Status   | Text to record, or tone in question                                                  |
| ----------------- | -------- | ------------------------------------------------------------------------------------ |
| `tone-spo2-pulse` | `unsure` | 50 ms pulse whose pitch rises from 400 Hz at 50 % SpO2 to 1000 Hz at 100 % (OQ-020). |

### MonitorC3

| Id             | Status   | Text to record, or tone in question                                           |
| -------------- | -------- | ----------------------------------------------------------------------------- |
| `tone-startup` | `unsure` | Four tones of 0.25 s each, 880, 990, 1110 and 1320 Hz, without gaps (OQ-544). |

### MonitorB8

| Id                    | Status   | Text to record, or tone in question                                                                    |
| --------------------- | -------- | ------------------------------------------------------------------------------------------------------ |
| `tone-alarm-reminder` | `unsure` | One 110 ms square pulse at 510 Hz, planned every 120 s while an audio-off group is selected (OQ-1346). |
| `tone-beat`           | `unsure` | 50 ms sine pulse at 1000 Hz per beat (OQ-1347).                                                        |
| `tone-pulse`          | `unsure` | 50 ms sine pulse whose pitch rises from 400 Hz at 50 % SpO2 to 1000 Hz at 100 % (OQ-1348).             |
| `tone-startup`        | `unsure` | One 500 ms square beep at 397 Hz when the normal screen appears (OQ-1350).                             |
| `tone-power-fail`     | `unsure` | Square 510 Hz, 200 ms on and 200 ms off, continuous, at the device maximum (OQ-1351).                  |
| `tone-touch`          | `unsure` | 20 ms sine click at 1000 Hz at the touch (OQ-1352).                                                    |

### MonitorD3

| Id                      | Status   | Text to record, or tone in question                                                                                                       |
| ----------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `tone-alarm-reminder`   | `unsure` | One 210 ms pulse of the alarm timbre at 599.4 Hz, planned every 60 s while alarms or audio are off and the reminder tone is on (OQ-2378). |
| `tone-pulse`            | `unsure` | 55 ms pulse of the QRS timbre whose pitch rises from 587.07 Hz at 90 % SpO2 to 652.3 Hz at 100 % (OQ-2376).                               |
| `tone-nibp-done`        | `unsure` | One 210 ms pulse of the QRS timbre at 652.3 Hz when a NIBP measurement ends with a result (OQ-2377).                                      |
| `voice-connect-cable`   | `unsure` | "Connect pads cable." (about 1.3 s, OQ-2384)                                                                                              |
| `voice-apply-pads`      | `unsure` | "Apply pads." (about 1.0 s, OQ-2385)                                                                                                      |
| `voice-analyzing`       | `unsure` | "Analyzing now. Do not touch patient." (about 2.7 s, OQ-2386)                                                                             |
| `voice-shock-advised`   | `unsure` | "Shock advised. Charging." (about 1.7 s, OQ-2387)                                                                                         |
| `voice-press-shock`     | `unsure` | "Do not touch patient. Press the shock button." (about 2.6 s, OQ-2388)                                                                    |
| `voice-shock-delivered` | `unsure` | "Shock delivered." (about 0.9 s, OQ-2389)                                                                                                 |
| `voice-no-shock`        | `unsure` | "No shock advised." (about 1.2 s, OQ-2390)                                                                                                |
| `voice-paused-cpr`      | `unsure` | "Paused. If needed, begin CPR." (about 2.5 s, OQ-2391)                                                                                    |
| `voice-nsa-monitor`     | `unsure` | "No shock advised. If needed, press Pause for CPR." (about 3.4 s, OQ-2392)                                                                |
| `voice-impedance-high`  | `unsure` | "Impedance too high. Shock not delivered." (about 2.6 s, OQ-2393)                                                                         |
| `voice-ventilate`       | `unsure` | The ventilation prompt of the CPR metronome, wording unknown (about 1.5 s, OQ-2394).                                                      |
