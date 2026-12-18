# 05 Alarms

The alarm system is in scope (MD-4). This chapter owns the alarm model, the physiological and technical alarms, their priorities, the visual signals (alarm area messages, parameter window alarm boxes, the alarm light, the colour of the audio pause key), the choice of the alarm tone, the audio pause, the audio-off groups, the `Alarms Setup` menu, the alarm tab of every parameter menu and the alarm fields of the setup profile (`B8-SET-200..299`). Geometry, fonts and colour tokens belong to 02, the parameter values, windows and their other menu tabs to 04, the power and standby states and the setup profile structure to 03, the alarm light hardware to 01, the tone definitions and the message catalogue to 12, and the Not Implemented notice to 11.

Conventions. An "alarm" is one alarm text with its condition; there is at most one instance of each text (the basic and the critical HR alarm below the low limits are both `Brady`). Priorities are high, medium, low and informational. "Active" means the condition holds and the alarm is signalled; "acknowledged" means an audio pause silenced it while its condition still holds; "latched" means a high-priority physiological alarm whose condition ended but which is still signalled; "deactivated" means the pause key removed a technical alarm until its condition ends. A value is "displayed" when 04 shows it as a number in its window (not `---`). All limits are in the units of 04 (HR and PR /min, SpO2 %, NIBP and EtCO2 mmHg, RR /min, T1 °C). Screen texts are verbatim in backticks. Timings are nominal; tests use a fake clock.

**Derived arrhythmia alarms (MD-16; OQ-1220).** The simulated monitor has no arrhythmia algorithm: it derives the three lethal arrhythmia alarms `Asystole`, `V Fib/V Tach` and `V Tach` from the rhythm descriptor of the server patient snapshot (`rhythm.generator.id` and `rhythm.rateBpm`), the same descriptor the platform's shock advisory analysis reads. All other arrhythmia alarms (atrial, ventricular ectopy, pauses, ST, QT) are out of scope (11).

## Alarm model

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ALM-001 | Every alarm is physiological (a displayed value equal to or beyond a limit, apnea, or a derived arrhythmia) or technical (a sensor, cable, line or NIBP measurement problem). Its priority is high, medium or low; informational messages (for example the Not Implemented notice of 11) share the alarm area at the lowest rank, never latch and never sound. | MD-3 |
| B8-ALM-002 | The alarm state is device-side: the device sends no device action for alarms, and the server does not know them. The only server inputs are the patient snapshot (values, attachments, rhythm) and the instructor conditions of 03 and 04. | MD-4 |
| B8-ALM-003 | A limit alarm compares the displayed value with its limits: it holds while the value is equal to or above the high limit, or equal to or below the low limit. A value that 04 does not display (`---`, measurement off) holds no limit alarm. | - |
| B8-ALM-004 | A limit set to `OFF` never triggers. A parameter whose alarm is set to `Alarm Off` (or whose `Alarm on` box is cleared) raises none of its limit alarms; an active or latched alarm of it ends in the frame it is switched off. | - |
| B8-ALM-005 | At switch-on no alarm is active, no pause runs and every activation criterion starts unmet; limits, on/off states, priorities, volumes and the audio-off group come from the setup profile in force (03). | MD-9 |
| B8-ALM-006 | A change of a limit, of an on/off state or of a priority is evaluated at once: an alarm starts or ends in the frame of the change (a latched alarm stays latched), and an active alarm takes its new priority at once (OQ-1257). | OQ-1257 |
| B8-ALM-007 | A raised priority of an active or acknowledged alarm (critical limit reached, a priority change to high, the forced `V Tach` rule of B8-ALM-148) counts as an escalation to high for the breakthrough rule (B8-ALM-141). | OQ-1257 |
| B8-ALM-008 | A limit alarm starts with the first displayed value that holds its condition and ends with the first displayed value strictly inside the limits; there is no extra alarm delay and no hysteresis (OQ-1231). | OQ-1231 |
| B8-ALM-009 | The alarm with the highest priority decides the tone (B8-ALM-110) and the alarm light (B8-ALM-100); lower alarms stay visible in the alarm area and in their windows. | - |
| B8-ALM-010 | Alarms are evaluated in every powered-on state of 03 in which the main screen runs, also while a menu panel is open; they are not evaluated during start-up, standby and off. | - |
| B8-ALM-011 | The priorities offered in the menus are fixed priorities only; `Escalating` is not offered (OQ-1250). | OQ-1250 |

## Physiological alarms

Each row is one alarm pair or alarm. "Prio" is the factory priority (setup field in brackets); "Box" is the numeric that gets the alarm box (B8-ALM-090, B8-ALM-093). Activation criteria are in the next section.

| ID | Alarm text | Condition | Prio (field) | Box | Source |
| --- | --- | --- | --- | --- | --- |
| B8-ALM-020 | `Tachy` | displayed ECG HR ≥ HR high limit (`alarms.hr`) | medium (`alarms.priority.tachy`, OQ-1224) | HR | OQ-1224 |
| B8-ALM-021 | `Brady` | displayed ECG HR ≤ HR low limit | medium (`alarms.priority.brady`, OQ-1224) | HR | - |
| B8-ALM-022 | `Tachy` (critical) | HR ≥ critical high limit (`alarms.hrCritical`, critical alarm on): the same `Tachy` alarm at high priority | high, fixed | HR | OQ-1230 |
| B8-ALM-023 | `Brady` (critical) | HR ≤ critical low limit: the same `Brady` alarm at high priority | high, fixed | HR | OQ-1230 |
| B8-ALM-024 | `SpO2 high`, `SpO2 low` | displayed SpO2 ≥ high limit, ≤ low limit (`alarms.spo2`; factory high `OFF`) | medium (`alarms.priority.spo2High`, `.spo2Low`) | SpO2 | OQ-1224 |
| B8-ALM-025 | `SpO2 high`, `SpO2 low` (critical) | SpO2 ≥ critical high, ≤ critical low (`alarms.spo2Critical`): the same alarms at high priority | high, fixed | SpO2 | OQ-1230 |
| B8-ALM-027 | `PR(SpO2) high`, `PR(SpO2) low` | displayed PR of the SpO2 window ≥ high, ≤ low (`alarms.prSpo2`, factory `Alarm Off`) | as `Tachy` / `Brady` (`alarms.priority.tachy`, `.brady`) | PR (OQ-1255) | - |
| B8-ALM-028 | `NIBP Sys high`, `NIBP Sys low` | the systolic value of the displayed NIBP result ≥ high, ≤ low (`alarms.nibpSys`) | medium (`alarms.priority.nibp`) | NIBP (OQ-1255) | - |
| B8-ALM-029 | `NIBP Dia high`, `NIBP Dia low` | diastolic value ≥ high, ≤ low (`alarms.nibpDia`) | medium (`alarms.priority.nibp`) | NIBP | - |
| B8-ALM-030 | `NIBP Mean high`, `NIBP Mean low` | mean value ≥ high, ≤ low (`alarms.nibpMean`) | medium (`alarms.priority.nibp`) | NIBP | - |
| B8-ALM-031 | `EtCO2 high`, `EtCO2 low` | displayed EtCO2 ≥ high, ≤ low (`alarms.etco2`) | medium (`alarms.priority.co2`) | EtCO2 | OQ-1224 |
| B8-ALM-032 | `RR (CO2) High`, `RR (CO2) Low` | displayed RR from CO2 ≥ high, ≤ low (`alarms.rrCo2`) | medium (`alarms.priority.rrCo2`) | RR (OQ-1255) | OQ-1224 |
| B8-ALM-033 | `Apnea (CO2)` | no breath detected by the CO2 measurement of 04 for `alarms.apneaLimitS` (factory 20 s), where a chest compression is no breath (B8-CO2-005); ends at the next detected breath | high (`alarms.priority.apneaCo2`) | RR | OQ-1222, OQ-1224 |
| B8-ALM-034 | `T1 high`, `T1 low` | displayed T1 ≥ high, ≤ low (`alarms.t1`) | medium (`alarms.priority.temperature`) | T1 | OQ-1224 |
| B8-ALM-035 | `Asystole` | derived asystole (B8-ALM-060) | high, fixed | HR | - |
| B8-ALM-036 | `V Fib/V Tach` | derived chaotic ventricular rhythm (B8-ALM-060) | high, fixed | HR | - |
| B8-ALM-037 | `V Tach` | derived ventricular tachycardia (B8-ALM-061) | high (`alarms.priority.vTach`, OQ-1223) | HR | - |

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ALM-038 | A basic and a critical limit of the same direction drive one alarm instance: the instance has the basic priority while only the basic limit is reached and high priority while the critical limit is reached; it returns to the basic priority when the value is back between the two limits. | - |
| B8-ALM-039 | The critical alarms work only while their basic alarm is on; with the basic alarm off the critical limits are greyed and never trigger. | - |
| B8-ALM-040 | The NIBP limit alarms are evaluated once per completed NIBP result (manual, cycling or STAT, 04); the condition holds while that result is displayed and is evaluated again with the next result. Cuff pressure during a measurement never triggers an alarm. | - |
| B8-ALM-041 | While `Apnea (CO2)` is active, `RR (CO2) Low` and `EtCO2 low` are not raised; an active or acknowledged one of them ends in the frame the apnea alarm starts. | OQ-1222 |

## Activation criteria

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ALM-050 | The HR alarms (`Tachy`, `Brady`, basic and critical) and the derived arrhythmia alarms are armed after 30 s of continuously valid ECG (cable on, no limb electrode off, 04). They disarm when the ECG becomes invalid and need 30 s of valid ECG again. | - |
| B8-ALM-051 | The SpO2 and PR(SpO2) alarms are armed after 60 s of continuously active SpO2 measurement (probe on, values displayed); they disarm when the measurement stops and need 60 s again. | - |
| B8-ALM-052 | The NIBP alarms are armed once an NIBP measurement (manual, cycling or STAT) has been started since switch-on. | - |
| B8-ALM-053 | The T1 alarms are armed as soon as 04 displays a temperature value; they disarm when the probe is off (the channel is deactivated, B8-ALM-074). | - |
| B8-ALM-054 | The CO2 alarms (`EtCO2`, `RR (CO2)`, `Apnea (CO2)`) are armed after 60 s of continuous CO2 measurement without apnea once the displayed RR has been at least 3 /min; until then the CO2 window shows `Apnea deactivated` in its message line (04 places it) (OQ-1260). They disarm while the sampling line is off (B8-ALM-072). | OQ-1260 |
| B8-ALM-055 | A disarmed alarm is never raised; a disarming ends an active or acknowledged alarm of that parameter in the same frame (a latched one stays latched until cleared, B8-ALM-144). The limits stay shown in the window. | - |

## Derived arrhythmia alarms

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ALM-060 | The rhythm class is read from the snapshot rhythm: generator `asystole` is asystole; generators `fibrillation` and `polymorphic-vt` are a chaotic ventricular rhythm; every other generator is classified by B8-ALM-061. The device never reads the physiology catalogue. | OQ-1220 |
| B8-ALM-061 | Generator `ventricular` with `rhythm.rateBpm` above 100 /min is a ventricular tachycardia; at 100 /min or below (for example the idioventricular rhythm) it raises no arrhythmia alarm. Supraventricular, paced, AV block and PEA rhythms raise no arrhythmia alarm (their rate may raise `Tachy` or `Brady`). | OQ-1261 |
| B8-ALM-062 | A derived alarm starts 5 s after the rhythm of its class is first seen with the alarms armed (B8-ALM-050); a change to another class restarts the 5 s; it ends in the frame the rhythm leaves its class (OQ-1221). | OQ-1221 |
| B8-ALM-063 | Only one derived alarm is active at a time; `Asystole` and `V Fib/V Tach` have fixed high priority and are not in the priority lists. | - |
| B8-ALM-064 | While a derived alarm is active, `Tachy` and `Brady` (basic and critical) are not raised; an active one of them ends (OQ-1222). | OQ-1222 |
| B8-ALM-065 | ECG noise and motion flags of the snapshot do not create arrhythmia alarms; the device has no alarm for a noisy ECG or for paused arrhythmia detection. | OQ-1220 |
| B8-ALM-066 | The derived alarms are independent of the shock advisory classes of the other devices: a fine VF is `V Fib/V Tach`, never `Asystole`. | OQ-1220 |

## Technical alarms

| ID | Alarm text | Condition | Prio | Pause key | Source |
| --- | --- | --- | --- | --- | --- |
| B8-ALM-070 | `Leads off` | the ECG was valid at least once since switch-on or standby, and now the cable is removed (`ecgLeads.set` `none`) or a limb electrode of the connected set is off (`RA`, `LA`, `LL`; `RL` of a 5-wire or 12-lead set); ends when the cable and every limb electrode are on (OQ-1243, OQ-1262) | medium (`alarms.priority.leadsOff`, OQ-1225) | deactivated (B8-ALM-123) | OQ-1243 |
| B8-ALM-071 | `SpO2 probe off` | SpO2 values were displayed at least once since switch-on or standby, and the probe has been off (`spo2Probe` false) for 5 s; ends when the probe is on | medium (`alarms.priority.spo2ProbeOff`, OQ-1225) | deactivated (B8-ALM-123) | - |
| B8-ALM-072 | `Check sample line` | the CO2 measurement was active at least once since switch-on or standby, and the sampling line is off (`co2Line` false); ends when the line is on | medium, fixed (OQ-1225) | acknowledged | OQ-1244 |
| B8-ALM-073 | `Check NIBP`, `NIBP air leakage`, `NIBP cuff occlusion`, `NIBP cuff loose` | an NIBP measurement ended without a result (04): the failure kinds `weakPulse`, `motion`, `timeOut` and a pulseless result (B8-NBP-030) give `Check NIBP`, `airLeak` gives `NIBP air leakage`, `overpressure` gives `NIBP cuff occlusion`, a measurement ended because the cuff is off (B8-NBP-063, B8-NBP-064) gives `NIBP cuff loose`; shown from the end of that measurement until the next NIBP start or switch-off | low, fixed (OQ-1225) | acknowledged | OQ-1245, OQ-1358 |
| B8-ALM-078 | `No SpO2 pulse` | SpO2 values were displayed at least once since switch-on or standby, the probe is on and 04 shows no SpO2 value because no pulse is detected (B8-SPO-012); ends when 04 shows values again or the probe comes off | medium, fixed (OQ-1264) | acknowledged | OQ-1264 |

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ALM-074 | A temperature probe taken off raises no alarm: the T1 channel is deactivated (04) and its limit alarms disarm. | - |
| B8-ALM-075 | A mains loss raises no alarm of this system: the monitor goes off, and the display's own power-failure signal belongs to 03 (B8-ALM-200). | MD-2 |
| B8-ALM-076 | Technical alarms never latch; their visual signal lasts as long as their condition, unless the pause key deactivates them. | - |
| B8-ALM-077 | A technical alarm and a physiological alarm of the same parameter can be active together; while `Leads off` is active the HR alarms are disarmed (B8-ALM-050), while `SpO2 probe off` is active the SpO2 and PR alarms are disarmed (B8-ALM-051). | - |

## Alarm area

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ALM-080 | The alarm area shows up to five message boxes from left to right, to the right of the indicator slot at its left end (geometry 02). | - |
| B8-ALM-081 | Order: high, medium, low, informational; within one priority physiological before technical, then the newest first (OQ-1251). | OQ-1251 |
| B8-ALM-082 | With more than five messages the last ones in the order are not shown; when a shown message ends, the next one in the order takes its place in the same frame. | - |
| B8-ALM-083 | Box colours (tokens of 02): high `alarmHighFill` (red) with `alarmHighText` (white); medium `alarmMediumFill` (yellow) with `alarmMediumText` (black); low `alarmLowFill` (cyan) with `alarmLowText` (black, OQ-1232); informational `alarmInfoFill` with `alarmInfoText`. The message boxes do not flash. | OQ-1232 |
| B8-ALM-084 | The box text is the alarm text of the tables above, centred, on one line or broken into two lines where it does not fit (`SpO2` / `low`). | - |
| B8-ALM-085 | Active and latched alarms are shown; acknowledged alarms and deactivated technical alarms are not (OQ-1234). | OQ-1234 |
| B8-ALM-086 | A message appears in the frame its alarm becomes active and disappears in the frame it ends (a latched alarm stays, B8-ALM-144). | - |
| B8-ALM-087 | Touching the indicator slot at the left end of the alarm area opens the `Alarms Setup` panel at its `Audible & Visual` tab. | - |
| B8-ALM-088 | Touching a message box has no effect (OQ-1252). | OQ-1252 |
| B8-ALM-089 | Indicator slot: during an audio pause, the pause indicator (red bell with a white cross) with the white countdown `m:ss` below it; otherwise, while an audio-off group is selected, the audio-off indicator (red crossed bell) with the group text `ALL`, `ECG`, `APN` or `APN ECG` below it; otherwise empty. With both, the pause indicator is shown (OQ-1253). | OQ-1253 |

## Parameter windows

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ALM-090 | While a physiological alarm is active or acknowledged, its numeric (column "Box") is drawn as black numerals inside a filled box of the priority colour: high red, flashing; medium yellow, flashing; low cyan, steady. In the "off" phase of a flash the numeric has its normal look. | - |
| B8-ALM-091 | Flash timing: medium period 1.6 s, box 0.8 s, normal 0.8 s; high period 0.5 s, box 0.25 s, normal 0.25 s (OQ-1233). The box phase starts in the frame the alarm becomes active. | OQ-1233 |
| B8-ALM-092 | With several alarms on one numeric the highest priority decides the colour and the flash. | - |
| B8-ALM-093 | Box targets: HR alarms and derived arrhythmias the HR numeric; SpO2 alarms the SpO2 numeric; PR alarms the PR value of the SpO2 window; NIBP alarms the value line of the NIBP window; `EtCO2` the EtCO2 numeric; `RR (CO2)` and `Apnea (CO2)` the RR numeric; T1 alarms the T1 numeric (OQ-1255). | OQ-1255 |
| B8-ALM-094 | A latched alarm whose value is back inside the limits does not draw the box (OQ-1240). | OQ-1240 |
| B8-ALM-095 | Technical alarms do not change the parameter windows; the sensor texts in the windows belong to 04. | - |
| B8-ALM-096 | Each window shows the limits of its alarm (glyph and position 02) as low then high value: `50 ⌐ 150`, with `OFF` for an off limit (`90 ⌐ OFF`). A parameter whose alarm is off also shows the alarm-off symbol (crossed bell) left of its limits (02, B8-SCR-041); the CO2 window shows it also while only `Apnea (CO2)` is off. | - |

## Alarm light and audio pause key

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ALM-100 | The right part of the alarm light (01) shows the highest priority among active and latched alarms: high flashing red, medium flashing yellow, low steady blue; dark without such an alarm. Acknowledged alarms do not drive it (B8-ALM-105). | - |
| B8-ALM-101 | The light flashes with the period and phase of B8-ALM-091 (medium 1.6 s, light on 0.8 s). | OQ-1233 |
| B8-ALM-102 | The left part of the alarm light is steady blue while an audio pause runs or an audio-off group is selected, and dark otherwise. | - |
| B8-ALM-103 | Both parts shine with the brightness `Alarm Light %` (B8-ALM-171). | - |
| B8-ALM-104 | Informational messages do not light the alarm light. | - |
| B8-ALM-105 | An acknowledged alarm does not drive the right part (OQ-1234); a new alarm that starts during a pause does (OQ-1235). | OQ-1234, OQ-1235 |
| B8-ALM-106 | The audio pause key at the right end of the main menu bar has a yellow background while at least one alarm is active, acknowledged, latched or deactivated, and an off-white background otherwise (OQ-1236). The bell icon is that of 02. | OQ-1236 |

## Audible signals

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ALM-110 | One alarm tone pattern sounds at a time: that of the highest priority among the audible alarms. An alarm is audible while it is active or latched, not acknowledged, and not in a selected audio-off group. | - |
| B8-ALM-111 | High priority: `tone-alarm-high` (the `Legacy` pattern of 12: three beeps, repeated every 1.0 s) repeats for as long as a high alarm is audible. | - |
| B8-ALM-112 | Medium priority: `tone-alarm-medium` (the `Legacy` pattern of 12: two beeps, repeated every 2.7 s) repeats for as long as a medium alarm is audible and no high alarm is. | - |
| B8-ALM-113 | Low priority: `tone-alarm-low` (one beep of 500 ms, 12) sounds once when a low alarm becomes audible and no higher alarm is audible; with `alarms.lowToneRepeat` `every25s` it repeats every 25 s while the low alarm stays audible and highest (OQ-1241). | OQ-1241 |
| B8-ALM-114 | When a higher-priority alarm becomes audible, the running lower pattern stops at once and the higher pattern starts from its beginning; when the highest audible priority drops (its last audible alarm ends or is silenced), the pattern of the new highest audible priority starts from its beginning; while the highest audible priority stays the same (a further alarm of it starts or ends) the running pattern continues. A low alarm whose beep was suppressed does not beep later. | - |
| B8-ALM-115 | The high and medium patterns play at `alarms.volumeHighMedium`, the low beep at `alarms.volumeLow`, the reminder at `sounds.reminderVolume` (B8-SET-303 of 12); volume steps as 12 defines them (B8-SND-019). | OQ-1258 |
| B8-ALM-116 | The alarm tone set is the `Legacy` set (high three beeps, medium two beeps, low one beep), a fixed profile constant (B8-SET-301 of 12). The `IEC` set is not modelled (OQ-1340). | OQ-1340 |
| B8-ALM-117 | Reminder: while an audio-off group is selected and at least one alarm of that group is active, `tone-alarm-reminder` sounds 2 min after the first such alarm became active and then every 2 min while one is active, at `sounds.reminderVolume` (OQ-1258). | OQ-1258 |
| B8-ALM-118 | Informational messages, technical deactivations and the pause countdown make no sound. | - |

## Audio pause

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ALM-120 | A press of the audio pause key while no pause runs and at least one alarm is active or latched starts a 2 min audio pause: the pause indicator appears with `2:00` and the left part of the alarm light turns blue. | - |
| B8-ALM-121 | That press acknowledges every active alarm: its tone stops, its message leaves the alarm area, its window keeps the alarm box (OQ-1234). | OQ-1234 |
| B8-ALM-122 | That press removes every latched alarm. | - |
| B8-ALM-123 | That press deactivates an active `Leads off` and `SpO2 probe off` while `alarms.techDeactivation` is on (factory on, OQ-1238): no tone, no message, no light until its condition ends; a later recurrence is a new alarm. | OQ-1238 |
| B8-ALM-124 | That press ends the active NIBP limit alarms until the next NIBP result is evaluated; they are not restored when the pause ends. | - |
| B8-ALM-125 | A second press during the 2 min pause of B8-ALM-120 starts a new pause of `alarms.pauseExtendedMin` (factory 2 min, OQ-1237) with the countdown restarted at the full time; it acknowledges the alarms that became active since, removes latched alarms and deactivates technical alarms as in B8-ALM-121 to B8-ALM-124. | OQ-1237 |
| B8-ALM-126 | A press while no pause runs and no alarm is active or latched starts a pause of `alarms.pauseExtendedMin` in advance (no alarm to acknowledge). | OQ-1237 |
| B8-ALM-127 | A press during any other pause (the pause of B8-ALM-125 or B8-ALM-126, or `Pause All Audio for 5 min`) ends the pause and restores the alarms (B8-ALM-129). | - |
| B8-ALM-128 | A pause ends when its countdown reaches `0:00`; the alarms are restored (B8-ALM-129). | - |
| B8-ALM-129 | Restoring: every acknowledged alarm whose condition still holds becomes active again (message back in the alarm area, tone, alarm light); the pause indicator disappears and the left part of the light goes dark unless an audio-off group is selected. | - |
| B8-ALM-130 | An alarm that becomes active during a pause is shown in the alarm area and in its window and drives the alarm light, but stays silent unless it breaks through (B8-ALM-141) (OQ-1235). | OQ-1235 |
| B8-ALM-131 | The countdown shows the remaining pause time as `m:ss` in white; it starts at the full time (`2:00`, `5:00`) and decreases once per second. | - |
| B8-ALM-132 | `Pause All Audio for 5 min` (`Audible & Visual` tab) starts a 5 min pause from any state, acknowledges every active alarm including the breakthrough alarms, removes latched alarms and allows no breakthrough during this pause; the countdown starts at `5:00`. | - |
| B8-ALM-133 | `Activate All Audible Alarms` ends any running pause, restores the alarms (B8-ALM-129) and sets the audio-off group to `None`. | - |
| B8-ALM-134 | A pause changes nothing else: limits, windows, NIBP cycling and the evaluation of conditions continue; the pause key works with any menu panel open and does not close it. | - |

## Breakthrough, latching and forced priority

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ALM-140 | Breakthrough alarms are `Asystole`, `V Fib/V Tach`, `V Tach` (at high priority) and the critical HR and SpO2 alarms (B8-ALM-022, B8-ALM-023, B8-ALM-025). | - |
| B8-ALM-141 | During a pause started by the pause key (B8-ALM-120, B8-ALM-125, B8-ALM-126), a breakthrough alarm that becomes active at high priority, or an acknowledged one that escalates to high (B8-ALM-007), is active and audible: message, high tone, red light. The pause and its countdown continue for the other alarms. | - |
| B8-ALM-142 | A breakthrough alarm already active when the pause key is pressed is acknowledged like any other alarm (OQ-1239). | OQ-1239 |
| B8-ALM-143 | No alarm breaks through `Pause All Audio for 5 min` or a selected audio-off group (the gas and airway-pressure alarms that would are not modelled). | - |
| B8-ALM-144 | Latching (`alarms.latching`, factory `highOnly`): an active, not acknowledged physiological alarm of a latching priority whose condition ends becomes latched; its message, tone and alarm light colour continue until the pause key or `Pause All Audio for 5 min` removes it (OQ-1240). | OQ-1240 |
| B8-ALM-145 | A latched alarm whose condition holds again becomes active again (one instance). | - |
| B8-ALM-146 | With `alarms.latching` `all` every physiological alarm latches; with `none` no alarm latches. Technical and informational messages never latch. | - |
| B8-ALM-147 | An acknowledged alarm whose condition ends during a pause ends without latching (OQ-1239). | OQ-1239 |
| B8-ALM-148 | `V Tach` with a priority below high becomes high when it has been active for more than 30 s, the HR is above the HR high limit and the HR is above 150 /min; it returns to its set priority when one of these stops holding. | - |

## Audio-off groups

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ALM-150 | The `Audible & Visual` tab offers one radio group under `Set audible alarms permanently Off`: `None`, `Apnea Audio Off`, `ECG Audio Off`, `Apnea & ECG Audio Off`, `All Alarms Audio Off`; exactly one is selected (factory `None`, `alarms.audioOffGroup`). | - |
| B8-ALM-151 | Group members: `Apnea Audio Off` silences `Apnea (CO2)`, `EtCO2 high`/`low` and `RR (CO2) High`/`Low`; `ECG Audio Off` silences `Tachy`, `Brady` (basic and critical), `PR(SpO2) high`/`low` and the derived arrhythmia alarms; `Apnea & ECG Audio Off` silences both; `All Alarms Audio Off` silences every alarm. | - |
| B8-ALM-152 | An alarm of a selected group never sounds; its message, window box and alarm light are unchanged. | - |
| B8-ALM-153 | A selected group shows the audio-off indicator (B8-ALM-089) and turns the left part of the alarm light blue (B8-ALM-102); selecting `None` removes both unless a pause runs. | - |
| B8-ALM-154 | The group selection is independent of the audio pause: selecting a group neither starts nor ends a pause. | - |

## Alarms Setup menu

The panel opens from the main menu bar key `Alarms Setup` (menu panel framework of 02: title, tabs, focus, `Close`, closing by `Home`).

```
Alarms Setup
  Alarm Limits      (bars, Auto Limits, Default Limits, Undo Settings, ▶, Close)
  Alarm Priorities  (ECG | Invasive Pressures | Other Parameters, list, Close)
  Arrhythmia        -> Not Implemented notice (11)
  Audible & Visual  (pause actions, audio-off groups, volumes, Alarm Light %, Close)
  Pause Monitoring  -> Not Implemented notice (11)
```

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ALM-160 | `Alarms Setup` opens the panel `Alarms Setup` with the tabs `Alarm Limits`, `Alarm Priorities`, `Arrhythmia`, `Audible & Visual`, `Pause Monitoring` (left to right); it opens at `Alarm Limits`, or at `Audible & Visual` from the indicator slot (B8-ALM-087). | - |
| B8-ALM-161 | Selecting `Arrhythmia` or `Pause Monitoring` shows the Not Implemented notice (11); the selected tab does not change. | MD-3 |
| B8-ALM-162 | `Alarm Limits` shows one bar per parameter alarm that is on, in rows of seven: `HR ECG`, `HR ECG Crit.`, `SpO2`, `SpO2 Crit.`, `PR SpO2`, `NIBP Sys`, `NIBP Mean`, `NIBP Dia`, `CO2 ET`, `RR CO2`, `T1` (OQ-1247); a parameter whose alarm is off is not listed. A bar is 66 px wide at x 30 + 84 i (x 30..599 for seven) and 262 px high; the two rows stand at the grid rows 0 and 3.5 (y 222 and 493; OQ-1479). | OQ-1247, OQ-1479 |
| B8-ALM-163 | Each bar is a card: a `buttonFill` label key 66 x 40 px with the two-line label on top and under it a black column of the card's width down to the card's bottom (y +40..+261). The high limit stands white on black in the top 28 px of the column and the low limit in its bottom 28 px, each separated from the middle by a 1 px divider in `panelLine` (y +68 and y +233). Between the dividers lies the 3 px line of the displayed value in the parameter colour, inset 4 px on each side (x +4..+61); there is none without a displayed value. No light card background surrounds the black column. | OQ-1479 |
| B8-ALM-164 | A limit set to `OFF` is drawn in grey as the end value of its scale (`100` for the SpO2 high limit) (OQ-1247). | OQ-1247 |
| B8-ALM-165 | Touching a bar (or selecting it with the knob) opens the menu of its parameter (04) at its alarm tab (B8-ALM-180 to B8-ALM-185). | - |
| B8-ALM-166 | Below the bars, in row 7 (y 765..822): `Auto Limits` (B8-ALM-190, x 95), `Default Limits` (B8-ALM-193, x 245), `Undo Settings` (B8-ALM-194, x 395; grey until one of the two was used in this opening of the panel), each 145 x 58 px and 5 px apart, then `▶` (grey: all bars fit on one page, OQ-1247), 66 x 58 px at x 545 (ending at x 610), and `Close`. | OQ-1247, OQ-1479 |
| B8-ALM-167 | `Alarm Priorities` shows the group keys `ECG`, `Invasive Pressures`, `Other Parameters` and the list of the selected group (factory `ECG`); each row has the alarm and its priority, and selecting a row opens a drop-down list of its allowed priorities (OQ-1248). `Invasive Pressures` shows the Not Implemented notice (11). | OQ-1248 |
| B8-ALM-168 | Rows and allowed priorities: `ECG`: `Tachy/PR high`, `Brady/PR low`, `ECG leads off`, `V Tach` (each `High`, `Medium`, `Low`); `Other Parameters`: `SpO2 high`, `SpO2 low` (`High`, `Medium`), `SpO2 probe off` (`Medium`, `Low`), `NIBP high/low`, `Temp high/low` (`High`, `Medium`, `Low`), `CO2 high/low`, `RR (CO2) high/low`, `Apnea (CO2)` (`High`, `Medium`). | OQ-1248 |
| B8-ALM-169 | `Audible & Visual` shows the keys `Activate All Audible Alarms` (row 0) and `Pause All Audio for 5 min` (row 1) at x 72 (158 x 58 px), the label `Set audible alarms permanently Off` in one line (left edge x 11, cap top y 398), the radio group of B8-ALM-150 at x 72 (158 x 58 px, rows 3 to 7: y 455, 532, 610, 687, 765) with labels in two lines (`Apnea`/`Audio Off`, `ECG`/`Audio Off`, `Apnea & ECG`/`Audio Off`, `All Alarms`/`Audio Off`; `None` in one), and at the right `Alarm Volume for:` (left edge x 308, cap top y 226) with `High & Medium Priority` (one line, left edge x 317, cap top 253), its bell (white, 22 x 24 px, centred at x 395 on the middle of the spinner) and its spinner (x 443..600, y 277..334, with speaker icons), `Low Priority` (left edge x 317, cap top 348) with its bell in the colour of the low priority (centred on y 401.5) and its spinner (y 373..430), and the spinner `Alarm Light %` (y 455..512, row 3) with its two-line label `Alarm Light`/`%` right-aligned at x 433 and centred on the spinner; and `Close`. The knob visits the keys, the radio buttons and then the three spinners (B8-SCR-082). | OQ-1481 |
| B8-ALM-170 | The volume spinners step 1-10 by 1 (factory 7 and 7); a change takes effect for the next pattern and plays one preview at the new value (`High & Medium Priority`: one pass of `tone-alarm-medium`; `Low Priority`: `tone-alarm-low`; 12, B8-SND-014) (OQ-1242). | OQ-1242 |
| B8-ALM-171 | `Alarm Light %` steps 10-100 by 10 (factory 100) and sets the brightness of both parts of the alarm light at once (OQ-1242). | OQ-1242 |
| B8-ALM-172 | Every change in the panel takes effect at once, without a confirmation, and lasts until switch-off or the next `Default Limits` (limits and on/off states only); the setup profile itself is changed only by 03. | - |

## Alarm tabs of the parameter menus

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ALM-180 | The ECG menu of 04 has the tab `HR/PR Alarms`: a table with the columns `Source`, `Value /min`, `High`, `Low`, `Alarm on` and the rows `HR(ECG) Tachy/Brady`, `Critical Tachy/Brady`, `PR(SpO2)`; below it `Primary HR Source:` `ECG`, `Delays Info >` and `Close`. | - |
| B8-ALM-181 | In `HR/PR Alarms` a touched row is highlighted; its `High` and `Low` cells are then adjusted with the up and down arrows or the rotary knob, and its `Alarm on` box toggles the alarm. A row whose alarm is off shows its limits in grey. `Value /min` shows the displayed rate or `---`. | - |
| B8-ALM-182 | The SpO2 menu of 04 has the tab `Alarms` with three columns `SpO2`, `SpO2 Critical`, `PR SpO2`; each column has a high spinner, a low spinner, a vertical scale bar (`100` to `30` `%`, `240` to `30` `/min`) with a marker at the current value, and below them the drop-down `Alarm On`/`Alarm Off` (`SpO2`, `PR SpO2`) or `Critical Alarm On`/`Critical Alarm Off`; a column whose alarm is off is greyed. Below the columns are `Delays Info >` and `Close`. | - |
| B8-ALM-183 | The NIBP menu of 04 has the tab `Alarms` with the columns `Sys`, `Mean`, `Dia`, each as a column of B8-ALM-182 with its own `Alarm On`/`Alarm Off` (OQ-1249). | OQ-1249 |
| B8-ALM-184 | The CO2 menu of 04 has the tab `Alarms` with the columns `EtCO2` and `RR`, each as a column of B8-ALM-182, plus the `Alarm On`/`Alarm Off` drop-down of `Apnea (CO2)` (OQ-1249). The apnea limit `alarms.apneaLimitS` has no control in the simulated menus; it comes from the setup profile (B8-SET-211, OQ-1246). | OQ-1249 |
| B8-ALM-185 | The temperature menu of 04 has the tab `Alarms` with one column `T1` as in B8-ALM-182 (OQ-1249). | OQ-1249 |
| B8-ALM-186 | A spinner changes its limit by one step per arrow press or knob detent within the range of B8-SET-200 to B8-SET-210; one step beyond the top of a high limit (or below the bottom of a low limit) gives `OFF` (OQ-1229); a low limit stays at least one step below its high limit and the arrow that would cross it does nothing. | OQ-1228, OQ-1229 |
| B8-ALM-187 | A critical limit stays outside its basic limit: moving a critical limit inside the basic one moves the basic limit with it; a basic limit cannot be moved beyond its critical limit. | - |
| B8-ALM-188 | The same alarm shows the same values wherever it is edited (`Alarm Limits` bar, `HR/PR Alarms`, the SpO2 `Alarms` tab); a change in one place is seen in the others and in the window limits at once. | - |
| B8-ALM-189 | `Delays Info >` shows the Not Implemented notice (11). | MD-3 |

## Auto Limits and Default Limits

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ALM-190 | `Auto Limits` sets new high and low limits for every parameter alarm that is on and has a displayed value, from the formulas below; the others keep their limits. Limits set to `OFF` stay `OFF`. | - |
| B8-ALM-191 | Formulas: HR and PR high = value × 1.25, low = value × 0.75 (value = average of the last 10 s); critical HR high × 1.4375, low × 0.5625; SpO2 ± 5; critical SpO2 ± 15; NIBP Sys, Dia, Mean high = value × 1.25 + 10, low = value × 0.75 − 10 mmHg; EtCO2 ± 1 % (OQ-1254); RR high = RR × 1.25 + 2, low = RR × 0.75 − 2; T1 ± 1.0 °C. | - |
| B8-ALM-192 | Each result is rounded to the nearest step of its limit and clamped to its range; a SpO2 high limit above 100 becomes 100 (OQ-1254); a critical limit that would fall inside its basic limit moves the basic limit (B8-ALM-187). | OQ-1254 |
| B8-ALM-193 | `Default Limits` restores the limits and the on/off states of every alarm from the setup profile in force (03). | - |
| B8-ALM-194 | `Undo Settings` restores the limits as they were before the last `Auto Limits` or `Default Limits` of this opening of the panel, then turns grey; it does not undo on/off states (OQ-1263). | OQ-1263 |
| B8-ALM-195 | After `Auto Limits`, `Default Limits` or `Undo Settings` every alarm is evaluated with the new limits at once (B8-ALM-006). | - |

## Cross-region rules

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ALM-200 | Mains loss or switch-off (03) ends every alarm, pause and tone at once; the display's power-failure signal and its yellow light belong to 03 and are not alarms of this chapter. | MD-2 |
| B8-ALM-201 | After a switch-on that follows a mains loss, the alarm settings (limits, on/off, priorities, volumes, `Alarm Light %`, audio-off group) follow the retention rule of 03 (kept up to 15 min, else the profile); pause, acknowledgements, latches and activation timers are not kept (OQ-1256). | OQ-1256 |
| B8-ALM-202 | Entering standby (03) ends every alarm and pause; leaving it starts the activation criteria and the arming of the technical alarms anew (B8-ALM-050 to B8-ALM-054, B8-ALM-070 to B8-ALM-072). | - |
| B8-ALM-203 | An NIBP failure reported by 04 (instructor condition "next NIBP failure") raises the alarm of B8-ALM-073; the next NIBP start, from any key, ends it. | MD-14 |
| B8-ALM-204 | A new NIBP result replaces the evaluation of the previous one (B8-ALM-040); a result that 04 clears or replaces by dashes ends the NIBP limit alarms. | - |
| B8-ALM-205 | The Not Implemented notice (MD-3) is an informational message of the alarm area and is ordered after all alarms (B8-ALM-081); it does not change the alarm light, the tones or the pause key colour. | MD-3 |

## Transitions

Two regions. `alarm[<text>]` is one region per alarm text (parallel instances); `audio` is one region for the pause. Timers: `timer.delay[<text>]` (5 s for `SpO2 probe off` and the derived arrhythmias, `alarms.apneaLimitS` for `Apnea (CO2)`, 0 s otherwise), `timer.pause` (120 s, `alarms.pauseExtendedMin`, or 300 s), `timer.countdown` 1 s, `timer.flash` (B8-ALM-091), `timer.lowRepeat` 25 s, `timer.reminder` 120 s, `timer.vTachForce` 30 s. The arming timers of B8-ALM-050 to B8-ALM-054 are guards (`armed`). `breakthrough` means the alarm is in the set of B8-ALM-140 at high priority and `audio` is `pauseFirst` or `pauseExtended`.

### Alarm instance (AI)

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| AI01 | `inactive` | `cond.true` | `armed`, delay 0 s | `active` | message, window box, light, tone per B8-ALM-110; silent if a pause runs unless `breakthrough` | B8-ALM-008, -086, -130 |
| AI02 | `inactive` | `cond.true` | `armed`, delay > 0 s | `pending` | `start:timer.delay` | B8-ALM-033, -062, -071 |
| AI03 | `pending` | `cond.false` | - | `inactive` | `stop:timer.delay` | B8-ALM-062, -071 |
| AI04 | `pending` | `timer.delay` | - | `active` | as AI01 | B8-ALM-033, -062, -071 |
| AI05 | `active` | `cond.false` | physiological and priority latches (`alarms.latching`) | `latched` | message, tone and light stay; window box ends | B8-ALM-144, -094 |
| AI06 | `active` | `cond.false` | otherwise | `inactive` | remove message, box, light share, tone | B8-ALM-086 |
| AI07 | `active` | `pause.ack` (AP01, AP03, AP07) | `Leads off` or `SpO2 probe off`, `alarms.techDeactivation` on, not AP07 | `deactivated` | remove message, light share, tone | B8-ALM-123 |
| AI08 | `active` | `pause.ack` | NIBP limit alarm, not AP07 | `inactive` | removed until the next NIBP result | B8-ALM-124 |
| AI09 | `active` | `pause.ack` | otherwise | `acknowledged` | stop tone; remove message; window box stays; no light share | B8-ALM-121, -132 |
| AI10 | `acknowledged` | `cond.false` | - | `inactive` | remove window box | B8-ALM-147 |
| AI11 | `acknowledged` | `pause.restore` (AP04, AP05, AP06, AP08) | - | `active` | message back; tone and light per B8-ALM-110 | B8-ALM-129 |
| AI12 | `acknowledged` | `priority.raisedToHigh` | in B8-ALM-140, `audio` is `pauseFirst` or `pauseExtended` | `active` | high tone, red light, message (breakthrough) | B8-ALM-007, -141 |
| AI13 | `latched` | `cond.true` | - | `active` | window box again | B8-ALM-145 |
| AI14 | `latched` | `pause.clearLatched` (AP01, AP03, AP07) | - | `inactive` | remove message, light share, tone | B8-ALM-122, -125, -132 |
| AI15 | `deactivated` | `cond.false` | - | `inactive` | - | B8-ALM-123 |
| AI16 | `pending`, `active`, `acknowledged`, `deactivated` | `disarm` | - | `inactive` | remove all signals | B8-ALM-055 |
| AI17 | any | `alarm.off`, `standby`, `power.off` | - | `inactive` | remove all signals | B8-ALM-004, -200, -202 |

### Audio pause (AP)

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| AP01 | `normal` | `press.pause` | an alarm is active or latched | `pauseFirst` | `pause.ack`, `pause.clearLatched`; `start:timer.pause` 120 s; indicator `2:00`; left light blue | B8-ALM-120 to -124 |
| AP02 | `normal` | `press.pause` | otherwise | `pauseExtended` | `start:timer.pause` `alarms.pauseExtendedMin`; indicator with the full time; left light blue | B8-ALM-126 |
| AP03 | `pauseFirst` | `press.pause` | - | `pauseExtended` | `pause.ack` (new alarms), `pause.clearLatched`; restart `timer.pause` with `alarms.pauseExtendedMin` | B8-ALM-125 |
| AP04 | `pauseExtended` | `press.pause` | - | `normal` | `pause.restore`; indicator off | B8-ALM-127, -129 |
| AP05 | `pauseAll5` | `press.pause` | - | `normal` | `pause.restore` | B8-ALM-127 |
| AP06 | `pauseFirst`, `pauseExtended`, `pauseAll5` | `timer.pause` | - | `normal` | `pause.restore` | B8-ALM-128 |
| AP07 | any | `select.pauseAll5` | - | `pauseAll5` | `pause.ack` (breakthrough alarms included), `pause.clearLatched`; `start:timer.pause` 300 s; indicator `5:00` | B8-ALM-132 |
| AP08 | any | `select.activateAll` | - | `normal` | `pause.restore`; `alarms.audioOffGroup` = `None` | B8-ALM-133 |
| AP09 | any pause | `timer.countdown` | - | same | indicator shows the remaining `m:ss` | B8-ALM-131 |
| AP10 | any | `standby`, `power.off` | - | `normal` | stop timers; indicator off | B8-ALM-200, -202 |

## Timings

| Item | Value | Source |
| --- | --- | --- |
| Arming of HR and arrhythmia alarms | 30 s of valid ECG | B8-ALM-050 |
| Arming of SpO2 and PR alarms | 60 s of SpO2 measurement | B8-ALM-051 |
| Arming of CO2 alarms | 60 s without apnea, RR at least 3 /min | B8-ALM-054; OQ-1260 |
| Limit alarm delay | 0 s | B8-ALM-008; OQ-1231 |
| Derived arrhythmia detection | 5 s | B8-ALM-062; OQ-1221 |
| `SpO2 probe off` after the probe is off | 5 s | B8-ALM-071 |
| Apnea limit | `alarms.apneaLimitS`, factory 20 s | B8-ALM-033 |
| Window box and light flash, medium | period 1.6 s, on 0.8 s | B8-ALM-091, -101 |
| Window box and light flash, high | period 0.5 s, on 0.25 s | B8-ALM-091; OQ-1233 |
| First audio pause | 2 min | B8-ALM-120 |
| Second-press or advance pause | `alarms.pauseExtendedMin` (2 or 5 min, factory 2) | B8-ALM-125, -126; OQ-1237 |
| `Pause All Audio for 5 min` | 5 min | B8-ALM-132 |
| Countdown step | 1 s | B8-ALM-131 |
| Low tone repetition | once (factory) or every 25 s | B8-ALM-113; OQ-1241 |
| Audio-off reminder | every 2 min | B8-ALM-117 |
| Forced `V Tach` high | after 30 s | B8-ALM-148 |
| Alarm tone patterns | `Legacy` patterns of 12: high pass 1.0 s, medium pass 2.7 s, low one 500 ms beep | B8-ALM-111 to B8-ALM-113; 12 tone table |

## Sounds

Tone ids of 12 (definitions and volume steps there).

| Tone | When | Source |
| --- | --- | --- |
| `tone-alarm-high` | repeating while a high alarm is the highest audible alarm | B8-ALM-111 |
| `tone-alarm-medium` | repeating while a medium alarm is the highest audible alarm | B8-ALM-112 |
| `tone-alarm-low` | once when a low alarm becomes the highest audible alarm (every 25 s with `alarms.lowToneRepeat` `every25s`) | B8-ALM-113 |
| `tone-alarm-reminder` | every 2 min while an audio-off group is selected and an alarm of the group is active, at `sounds.reminderVolume` | B8-ALM-117 |

Only one of the first three plays at a time (B8-ALM-110, B8-ALM-114); the reminder plays over nothing else because no alarm of an off group sounds. No other tone belongs to this chapter.

## Configuration

Setup profile group `alarms` (structure 03). A limit object is `{ enabled, high, low }` with each limit a number or `off`; a lower limit stays below its upper limit. All values apply at switch-on and with `Default Limits`.

| ID | Setup field | On-screen setting | Choices | Factory | Source |
| --- | --- | --- | --- | --- | --- |
| B8-SET-200 | `alarms.hr` | `HR(ECG) Tachy/Brady`, bar `HR ECG` | on/off; 30-240 /min, step 5, `off` | on, low 50, high 150 | OQ-1226, OQ-1228 |
| B8-SET-201 | `alarms.hrCritical` | `Critical Tachy/Brady`, bar `HR ECG Crit.` | as `alarms.hr`, outside its limits | on, low 40, high 180 | OQ-1226, OQ-1230 |
| B8-SET-202 | `alarms.spo2` | SpO2 `Alarms` column `SpO2`, bar `SpO2` | on/off; 30-100 %, step 1, `off` | on, low 90, high `off` | OQ-1226 |
| B8-SET-203 | `alarms.spo2Critical` | column `SpO2 Critical`, bar `SpO2 Crit.` | as `alarms.spo2`, outside its limits | on, low 88, high `off` | OQ-1226 |
| B8-SET-204 | `alarms.prSpo2` | `PR(SpO2)`, column `PR SpO2`, bar `PR SpO2` | on/off; 30-240 /min, step 5, `off` | off, low 50, high 150 | OQ-1226 |
| B8-SET-205 | `alarms.nibpSys` | NIBP `Alarms` column `Sys`, bar `NIBP Sys` | on/off; 10-250 mmHg, step 5, `off` | on, low 80, high 180 | OQ-1226 |
| B8-SET-206 | `alarms.nibpMean` | column `Mean`, bar `NIBP Mean` | as `alarms.nibpSys` | on, low 60, high 140 | OQ-1226 |
| B8-SET-207 | `alarms.nibpDia` | column `Dia`, bar `NIBP Dia` | as `alarms.nibpSys` | on, low 40, high 100 | OQ-1226 |
| B8-SET-208 | `alarms.etco2` | CO2 `Alarms` column `EtCO2`, bar `CO2 ET` | on/off; 1-99 mmHg, step 1, `off` | on, low 30, high 45 | OQ-1227 |
| B8-SET-209 | `alarms.rrCo2` | column `RR`, bar `RR CO2` | on/off; 1-60 /min, step 1, `off` | on, low 8, high 30 | OQ-1227 |
| B8-SET-210 | `alarms.t1` | temperature `Alarms` column `T1`, bar `T1` | on/off; 25.0-45.0 °C, step 0.1, `off` | on, low 36.0, high 39.0 | OQ-1227 |
| B8-SET-211 | `alarms.apneaLimitS` | none (profile only, B8-ALM-184) | 10-60 s, step 5 | 20 s | OQ-1246 |
| B8-SET-212 | `alarms.priority.tachy` | `Tachy/PR high` | high, medium, low | medium | OQ-1224 |
| B8-SET-213 | `alarms.priority.brady` | `Brady/PR low` | high, medium, low | medium | OQ-1224 |
| B8-SET-214 | `alarms.priority.vTach` | `V Tach` | high, medium, low | high | OQ-1223 |
| B8-SET-215 | `alarms.priority.leadsOff` | `ECG leads off` | high, medium, low | medium | OQ-1225 |
| B8-SET-216 | `alarms.priority.spo2High` | `SpO2 high` | high, medium | medium | OQ-1224 |
| B8-SET-217 | `alarms.priority.spo2Low` | `SpO2 low` | high, medium | medium | OQ-1224 |
| B8-SET-218 | `alarms.priority.spo2ProbeOff` | `SpO2 probe off` | medium, low | medium | OQ-1225 |
| B8-SET-219 | `alarms.priority.nibp` | `NIBP high/low` | high, medium, low | medium | OQ-1224 |
| B8-SET-220 | `alarms.priority.co2` | `CO2 high/low` | high, medium | medium | OQ-1224 |
| B8-SET-221 | `alarms.priority.rrCo2` | `RR (CO2) high/low` | high, medium | medium | OQ-1224 |
| B8-SET-222 | `alarms.priority.apneaCo2` | `Apnea (CO2)` | high, medium | high | OQ-1224 |
| B8-SET-223 | `alarms.priority.temperature` | `Temp high/low` | high, medium, low | medium | OQ-1224 |
| B8-SET-224 | `alarms.volumeHighMedium` | `High & Medium Priority` | 1-10 | 7 | OQ-1242 |
| B8-SET-225 | `alarms.volumeLow` | `Low Priority` | 1-10 | 7 | OQ-1242 |
| B8-SET-226 | `alarms.lightPercent` | `Alarm Light %` | 10-100, step 10 | 100 | OQ-1242 |
| B8-SET-227 | `alarms.audioOffGroup` | `Set audible alarms permanently Off` | `none`, `apnea`, `ecg`, `apneaEcg`, `all` | `none` | - |
| B8-SET-228 | `alarms.pauseExtendedMin` | none (care-unit setting) | 2, 5 min | 2 | OQ-1237 |
| B8-SET-229 | `alarms.latching` | none (care-unit setting) | `highOnly`, `all`, `none` | `highOnly` | - |
| B8-SET-230 | `alarms.techDeactivation` | none (care-unit setting) | on, off | on | OQ-1238 |
| B8-SET-231 | `alarms.lowToneRepeat` | none | `once`, `every25s` | `once` | OQ-1241 |

Fixed, not profile fields: the `Legacy` tone set (B8-ALM-116, B8-SET-301 of 12); `No SpO2 pulse` medium; `Asystole`, `V Fib/V Tach` and the critical alarms high; `Check sample line` medium; NIBP failure alarms low; PR alarms share `alarms.priority.tachy` and `alarms.priority.brady`.

## Server interface

- Patient facts read: vitals through the displayed values of 04 (`hr`, `spo2` and the PR of the pleth, `etco2`, `rr`, `temperatureC`; NIBP through the results 04 computes); attachments `ecgLeads { set, off }`, `spo2Probe`, `co2Line`, `tempProbe`, `nibpCuff` (through 04); `rhythm.generator.id`, `rhythm.rateBpm` (B8-ALM-060, B8-ALM-061); the breath schedule through the breath detection of 04 (B8-ALM-033).
- Device actions sent: none. The alarm state is device-side (B8-ALM-002).
- Instructor conditions: none new. The mains condition (03) ends all alarms (B8-ALM-200); the next NIBP failure (04) raises the NIBP failure alarm (B8-ALM-203).

## Not implemented entry points

Shown with the Not Implemented notice (11): the `Arrhythmia` and `Pause Monitoring` tabs (B8-ALM-161), the `PVC/SVC Alarms` tab of the ECG menu (04, B8-ECG-056), the `Invasive Pressures` group of `Alarm Priorities` (B8-ALM-167), `Delays Info >` (B8-ALM-189). Not offered at all (named for 11): arrhythmia algorithm settings (arrhythmia categories, atrial and ventricular alarms, PVC/SVC alarms, V Tach criteria, snapshot and print on alarm), ST, QT and invasive-pressure alarms, impedance-respiration alarms, FiCO2, the second SpO2, the `Escalating` priority and the NIBP control measurement (OQ-1250), the `IEC` tone set, the alarm history and clinical logs, alarm printing, remote and central alarms, views of other beds, the remote alarm device and nurse call, sleep mode and `Pause Monitor & Central`, minimum alarm volume, alarm locks and guard limits, the configurable alarm delays, the configuration warning signs (OQ-1259), the acknowledgement of a single alarm by touching its message (OQ-1252), and the `Deactivate ECG Leads Off`, `Deactivate SpO2 Probe Off` and `Deactivate Apnea Alarm` keys of the parameter menus.
