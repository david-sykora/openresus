# 08 Synchronised cardioversion

Conventions as in [07-manual-therapy](07-manual-therapy.md): screen texts in backticks, positions in
logical px of the 800 x 480 screen, `SY01`... are rows of the [transition table](#transitions). Sync
is a flag inside Manual Defib mode (status `sync.on`), not a mode: every Manual Defib state, panel,
timing and tone of 07 applies unchanged unless a row here says otherwise. The alarm logic belongs to
05 (this chapter names the triggers), the lead and the ECG signal to 04, the Not Implemented notice
to 11.

## Entering and leaving sync

| ID         | Behaviour                                                                                                                                                                                                                                                                                                                                                                                                                   | Source  |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| D3-SYN-001 | `Enter Sync` (`soft2`, Manual Defib mode, sync off) opens the confirmation dialog: a dialog of 02 titled `Prompt` (D3-SCR-080; the therapy window is not drawn while it is open, D3-SCR-019) with the centred bold text `Are you sure to enter [SYNC]?`; `soft2` becomes `Confirm`, `soft3` becomes `Cancel`, `soft1` is blank; `Confirm` has the focus.                                                                    | OQ-2310 |
| D3-SYN-002 | In the dialog `Confirm` (soft key, or the navigation knob pressed with the focus on it) switches sync on and closes the dialog; `Cancel` (soft key, or knob press on it) closes the dialog with sync off. The knob rotation moves the focus between the two. The dialog has no timeout.                                                                                                                                     | OQ-2310 |
| D3-SYN-003 | While the dialog is open the energy keys, `charge` and `shock` keep their effects of 07; the dialog stays open. Leaving the mode closes it with sync off.                                                                                                                                                                                                                                                                   | OQ-2310 |
| D3-SYN-004 | With sync on: the right column of the therapy window shows the `SYNC` label below the impedance indicator (`syncLabel`: the lit box is 145 x 38 px at x 635 to 779, window top + 51 to + 88, corners as before; the text `SYNC` in dark navy, class `therapyInfo`, is centred on x 707.5 with its cap top at + 61), `soft2` reads `Exit Sync`, the R-wave markers of D3-SYN-008 appear and status `sync` is `{ on: true }`. | -       |
| D3-SYN-005 | The `SYNC` label has a green box (`#78E63C`) that flashes with a period of 1.0 s: box lit 0.4 s, unlit 0.6 s (text `SYNC` in dark navy always visible), starting with the box lit when sync is switched on.                                                                                                                                                                                                                 | OQ-2311 |
| D3-SYN-006 | Switching sync on ends "alarm off" of 05 (D3-ALM-139): the alarm state becomes `normal`, so `soft3` shows `Alarm Reset` (05 D3-ALM-160).                                                                                                                                                                                                                                                                                    | -       |
| D3-SYN-007 | `Exit Sync` switches sync off at once (no dialog): the `SYNC` label and the R-wave markers disappear (markers already drawn scroll out with the trace), `soft2` reads `Enter Sync`, status `sync` is `{ on: false }`, and the alarms switch off with `Alarm Off` (05 D3-ALM-137, 07 D3-MAN-006). A charge in progress or stored stays, with its tones, light and auto-disarm timer.                                         | -       |

## R-wave detection and markers

| ID         | Behaviour                                                                                                                                                                                                                                                                                                  | Source                               |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| D3-SYN-008 | With sync on, each R wave detected on the ECG source of `wave1` gets a white marker: a short vertical white bar (about 3 x 10 px) at the top of the `wave1` row above the R peak, drawn at the sweep position of the peak; markers scroll and are erased with the trace.                                   | -                                    |
| D3-SYN-009 | The ECG source is the lead shown in `wave1` (04): `Pads` or a lead of the 3-lead or 5-lead cable. Changing the lead with the Lead Select key changes the detection source at once; there is no separate sync source setting.                                                                               | MD-9                                 |
| D3-SYN-010 | An R wave is detected for each QRS complex of the server rhythm on the displayed lead (the beat events of the waveform engine); no R wave is detected while the source is unavailable (`Pads` with the pads off or the pads cable unplugged; a cable lead with its electrodes off), and in asystole or VF. | README "Platform interface"; OQ-2312 |
| D3-SYN-011 | While sync is on and no R wave has been detected for 3 s, the notice line of the therapy window (07 D3-MAN-013) shows `R-Wave Not Detected`; it disappears with the next detected R wave or when sync goes off. While both apply, `Energy Changed. Please Recharge.` has precedence.                       | OQ-2313                              |

## Synchronised shock

| ID         | Behaviour                                                                                                                                                                                                                                                                                                        | Source           |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| D3-SYN-012 | With sync on, energy selection and charging work as in 07; the `SYNC` label, the markers and `Exit Sync` stay during charging and while charged; `soft1` shows `Disarm`.                                                                                                                                         | -                |
| D3-SYN-013 | With sync on and charged, a press of `shock` arms the synchronised shock: as long as `shock` stays held, the shock is delivered at the next detected R wave, 30 ms after its peak (the limit is below 60 ms). A press that started before charge done does not arm; the key must be pressed again while charged. | OQ-2312; OQ-2314 |
| D3-SYN-014 | Releasing `shock` before an R wave is detected cancels the attempt: no shock, the device stays charged with its tones, light and auto-disarm timer.                                                                                                                                                              | OQ-2314          |
| D3-SYN-015 | If no R wave is detected while `shock` is held, nothing is delivered; the auto disarm of 07 still runs and removes the charge at its time even if the key is still held.                                                                                                                                         | OQ-2317          |
| D3-SYN-016 | A delivered synchronised shock is a shock of 07 (counter, tones, light, `Shock Delivered`, impedance refusal D3-MAN-045) and sends `defibrillate { energyJ, synchronized: true, shockNumber, at }` with `at` the delivery time (R peak + 30 ms).                                                                 | MD-13            |
| D3-SYN-017 | After a delivered synchronised shock with `manual.syncAfterShock` `No`, sync switches off at the delivery as for `Exit Sync` (label, markers, `soft2`, status, `syncChanged`, `Alarm Off` by 05 D3-ALM-137); with `Yes`, sync stays on and the next charge and shock are synchronised again.                     | -                |
| D3-SYN-018 | `Enter Sync` while charging or charged keeps the charge; confirming sync makes the next `shock` press a synchronised one.                                                                                                                                                                                        | OQ-2315          |

## Mode changes, remote sync and server facts

| ID         | Behaviour                                                                                                                                                                                                                                                 | Source                      |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| D3-SYN-019 | Sync exists only in Manual Defib mode; every entry into the mode starts with sync off, and turning the knob away from `manual` with sync on switches sync off (with the charge removal of 07 D3-MAN-007).                                                 | MD-11                       |
| D3-SYN-020 | The device sends `syncChanged { on, at }` (without `mode`) at every change of the sync flag: on at `Confirm` (or `Local`), off at `Exit Sync`, at the automatic end after a shock and when the mode is left with sync on.                                 | README "Platform interface" |
| D3-SYN-021 | With `manual.remoteSync` on, `Enter Sync` opens the sync source dialog instead of D3-SYN-001: title `Select Sync Mode`, two buttons `Local` and `Remote` side by side and `Exit` below them, operated with the navigation knob (focus starts on `Local`). | OQ-2316                     |
| D3-SYN-022 | In the sync source dialog `Local` switches sync on directly (no confirmation dialog), `Exit` closes it with sync off, and `Remote` closes it with sync off and shows the Not Implemented notice (11); `Remote Sync` is never shown.                       | MD-27; OQ-2316              |

## Control matrix

Only the cells that differ from Manual Defib mode with sync off (07) are listed.

| State                          | `shock`                                       | `soft2`                  | `energyUp` / `energyDown`            | knob leaves `manual`     |
| ------------------------------ | --------------------------------------------- | ------------------------ | ------------------------------------ | ------------------------ |
| sync on, ready or charging     | no effect                                     | `Exit Sync` (SY08)       | as 07                                | sync off (SY13)          |
| sync on, charged, key up       | press: armed (SY09)                           | `Exit Sync` (SY08)       | as 07 (charge removed)               | sync off, charge removed |
| sync on, charged, `shock` held | R wave: shock (SY10); release: charged (SY11) | `Exit Sync`, charge kept | as 07 (charge removed, attempt ends) | sync off, charge removed |
| confirmation dialog open       | as 07                                         | `Confirm` (SY02)         | as 07                                | dialog closed, sync off  |

## Transitions

`rwave` = an R wave detected on the `wave1` source (D3-SYN-010). Timers: `timer.syncFlash` (1.0 s
period), `timer.noRwave` (3 s), `timer.syncDelay` (30 ms).

| ID   | From             | Event                       | Guard                        | To                    | Actions                                                                                  | Source                   |
| ---- | ---------------- | --------------------------- | ---------------------------- | --------------------- | ---------------------------------------------------------------------------------------- | ------------------------ |
| SY01 | sync off         | `Enter Sync`                | `manual.remoteSync` off      | `confirm`             | open `Prompt` dialog; `soft2` `Confirm`, `soft3` `Cancel`                                | D3-SYN-001               |
| SY02 | `confirm`        | `Confirm`                   | -                            | sync on               | close dialog; `SYNC` label flashing; markers; alarms on (05); `syncChanged { on: true }` | D3-SYN-002, -004 to -006 |
| SY03 | `confirm`        | `Cancel`                    | -                            | sync off              | close dialog                                                                             | D3-SYN-002               |
| SY04 | sync off         | `Enter Sync`                | `manual.remoteSync` on       | `source`              | open `Select Sync Mode` dialog                                                           | D3-SYN-021               |
| SY05 | `source`         | `Local`                     | -                            | sync on               | as SY02                                                                                  | D3-SYN-022               |
| SY06 | `source`         | `Remote`                    | -                            | sync off              | close dialog; Not Implemented notice (11)                                                | D3-SYN-022               |
| SY07 | `source`         | `Exit`                      | -                            | sync off              | close dialog                                                                             | D3-SYN-022               |
| SY08 | sync on          | `Exit Sync`                 | -                            | sync off              | label and markers off; `Alarm Off` (07, 05); `syncChanged { on: false }`; charge kept    | D3-SYN-007               |
| SY09 | sync on, charged | `shock` press               | -                            | `armed`               | none                                                                                     | D3-SYN-013               |
| SY10 | `armed`          | `rwave` + `timer.syncDelay` | pads on, impedance ≤ 300 Ω   | `shockDelivered` (07) | `defibrillate { synchronized: true }`; then SY12 or stay on                              | D3-SYN-013, D3-SYN-016   |
| SY11 | `armed`          | `shock` release             | -                            | sync on, charged      | none                                                                                     | D3-SYN-014               |
| SY12 | sync on          | shock delivered             | `manual.syncAfterShock` `No` | sync off              | as SY08 without the charge                                                               | D3-SYN-017               |
| SY13 | sync on          | knob leaves `manual`        | -                            | sync off              | `syncChanged { on: false }`                                                              | D3-SYN-019, D3-SYN-020   |
| SY14 | sync on          | `rwave`                     | -                            | sync on               | marker; restart `timer.noRwave`; clear `R-Wave Not Detected`                             | D3-SYN-008, D3-SYN-011   |
| SY15 | sync on          | `timer.noRwave`             | -                            | sync on               | notice `R-Wave Not Detected`                                                             | D3-SYN-011               |
| SY16 | `armed`          | `timer.autoDisarm` (07)     | -                            | `chargeRemoved` (07)  | as 07 MA10                                                                               | D3-SYN-015               |

## Timings

| Item                                   | Value                       | Source  |
| -------------------------------------- | --------------------------- | ------- |
| Synchronised delivery after the R peak | 30 ms (limit: below 60 ms)  | OQ-2312 |
| `SYNC` box flashing                    | period 1.0 s, lit 0.4 s     | OQ-2311 |
| `R-Wave Not Detected`                  | after 3 s without an R wave | OQ-2313 |

## Sounds

No tone of its own. `Enter Sync`, `Confirm`, `Cancel` and `Exit Sync` play `tone-key` (MD-21);
charging, charge-done and shock sounds are those of 07; the alarm tones that start with sync on are
those of 05.

## Configuration

Setup profile group `manual` (`Manual Defib Setup`).

| ID         | Setup field             | On-screen setting  | Choices     | Factory | Source  |
| ---------- | ----------------------- | ------------------ | ----------- | ------- | ------- |
| D3-SET-490 | `manual.syncAfterShock` | `Sync After Shock` | `Yes`, `No` | `No`    | -       |
| D3-SET-491 | `manual.remoteSync`     | `Remote Sync`      | on, off     | off     | OQ-2316 |

## Server interface

- Patient facts read: the rhythm through the ECG of `wave1` (beat events of the waveform engine,
  04), attachments `pads` and `ecgLeads { set, off }`, condition `therapyCable`.
- Device actions sent: `syncChanged { on, at }` and `defibrillate { energyJ, synchronized: true,
shockNumber, at }`.
- Status view: `sync` `{ on }`.
- Message keys triggered (catalogue in 12): `areYouSureEnterSync`, `rWaveNotDetected`,
  `selectSyncMode`; screen labels `screen.sync`, `screen.prompt`; soft keys `softkey.enterSync`,
  `softkey.exitSync`, `softkey.confirm`, `softkey.cancel`; dialog buttons `menu.syncSource.local`,
  `menu.syncSource.remote`, `menu.syncSource.exit`.

## Not implemented entry points

`Remote` in the sync source dialog (remote synchronised cardioversion through the multifunctional
connector, D3-SYN-022) shows the Not Implemented notice (11). Sync through external or internal
paddles is not offered (MD-9).
