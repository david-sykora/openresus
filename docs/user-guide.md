# User guide: running a training

This guide takes an instructor from an empty computer to a finished training with the debriefing.
It gives no clinical advice: the scenarios and the simulated devices are approximations for
practice, and OpenResus is not a medical device and must never be used for patient care (see the
[disclaimer](disclaimer.md)). Names in bold and texts in `code` are the words of the
English app.

![The training setup page: the QR code and the link for the participants, and the chosen scenario with its preview](../apps/web/src/landing/pictures/session-setup-light-en-1280.webp)

## What you need

- One computer that runs the server and, for the instructor, the control panel. A laptop is enough.
- Tablets, phones or second screens for the simulated monitors, one per participant or group, on
  the same network as the computer (the same Wi-Fi, or a cable on the same router). A device can
  also be a second browser window on the computer itself.
- A current browser on every device. The project tests only Chromium (Chrome, Edge) automatically;
  other browsers are not tested.
- Docker on the computer, to run the server from the published container image. This is the preferred
  way: nothing else has to be installed or built.
- Linux is the system that CI and the tests run on. macOS and Windows are not tested by the
  project.

Without Docker the server runs from source. Then the computer needs Node.js 24 or newer (the file
`.nvmrc` says `24`), pnpm 10 and git instead; on Windows use WSL 2. `corepack enable` gives the exact
pnpm of the `packageManager` field of `package.json` (10.24.0); Node 25 and later need
`npm install --global corepack` first. Without corepack, `npm install --global pnpm@10` works too.

The server also runs from an offline Raspberry Pi 4 image ([`rpi/README.md`](../rpi/README.md)),
which is not published; you build it yourself.

## Use it on a local network

In a training with other devices the server runs on the instructor's computer: one process serves the
web app, `/api` and Socket.IO from one port.

Find the address of the computer on the network (`hostname -I` on Linux, `ipconfig getifaddr en0` on
macOS, `ipconfig` on Windows). Take the one of the Wi-Fi or the cable, not one of Docker's own
(often `172.17.0.1`). Below it is `192.168.1.20`; replace it everywhere. Then start the server with
Docker or from source.

### With Docker (recommended)

```sh
docker run --detach --name openresus --restart unless-stopped \
  --publish 0.0.0.0:3000:3000 \
  --volume openresus-data:/data \
  --env PUBLIC_ORIGIN=http://192.168.1.20:3000 \
  openresus/openresus:latest
```

If Docker says that the name `openresus` is already in use (for example by the container of the quick
start), remove that container first with `docker stop -t 20 openresus && docker rm openresus`; the
data stays in the volume. `docker stop -t 20 openresus` stops the server, `docker start openresus`
starts it again, and `docker logs openresus` shows its log. Docker Compose, all settings, backup and
upgrade are in [`docker/README.md`](../docker/README.md).

### From source

In a terminal on the computer, build the production build:

```sh
git clone https://github.com/david-sykora/openresus.git && cd openresus
pnpm install
pnpm build           # the web app, into apps/web/dist
pnpm build:server    # the server bundle, dist/server/bin/main.mjs, and dist/migrations/
mkdir -p data
```

Write `.env`, which is the whole configuration, and start the server from the same folder:

```sh
cat > .env <<ENV
HOST=0.0.0.0
PORT=3000
OPENRESUS_DB_PATH=./data/openresus.sqlite
PUBLIC_ORIGIN=http://192.168.1.20:3000
WEB_ROOT=$PWD/apps/web/dist
ENV
pnpm start           # node --env-file-if-exists=.env dist/server/bin/main.mjs
```

Leave the terminal open: the server runs as long as it does. Press Ctrl+C to stop it.

### Open it

Open `http://192.168.1.20:3000` in the browser of the computer.

- Use the address, not `localhost`: the link and the QR code that you show to the participants are
  made from the address of the page you opened, and a tablet cannot open `localhost`.
- `PUBLIC_ORIGIN` lists the addresses the browsers open, each exactly as typed: scheme, host and
  port, separated by commas. A page opened on an address that is not listed does not connect.
- If the computer has a firewall, it must let the other devices reach TCP port 3000. To use another
  port, change the host port of `--publish` (`0.0.0.0:8080:3000`) with Docker, or `PORT` from source, and
  the port in `PUBLIC_ORIGIN` too.
- Every setting, with its default, is explained in [`docker/README.md`](../docker/README.md#variables)
  for the container, and in [`apps/server/README.md`](../apps/server/README.md) and
  [`.env.example`](../.env.example) for the server from source.

Read [Security when you expose it](../SECURITY.md#security-when-you-expose-it) once: there are no
accounts, and the instructor's access is a secret in a link.

### With the development server

To let other devices reach the development server (`pnpm dev`) instead, start the web app as
`pnpm dev --host` and add its address to the origins:
`PUBLIC_ORIGIN=http://localhost:5173,http://192.168.1.20:5173`. `HOST` can stay `127.0.0.1`. Open
the IP address, not a host name
([`apps/web/README.md`](../apps/web/README.md#reaching-the-development-server-from-other-devices)).

## Create a training

1. On the start page press **New training**. The app creates the training and opens its **Training
   setup** page.
2. The page has a section **Connect a device** with the **Training code** (six characters), a QR code and
   a link for the participants' devices, and a section **Scenario**.
3. Below that is **Control from another device** (reach it from **More**): the **Control panel link ·
   instructor only**. Save this link: without it you cannot reopen the training after closing the
   tab. Do not give it to participants.

If the page says that a tablet cannot open the address (`A tablet cannot open this address …`), you
opened the app by `localhost` or `127.0.0.1`: open it by the address of the computer instead.

## Choose a scenario, or none

In the section **Scenario** you choose one of the built-in scenarios or stay in **Manual mode**.

- **A built-in scenario** is the story of one patient in phases, with tasks for the team and a debriefing
  made from the run. Press **Change** (or **Choose**) to see the list: the scenarios are grouped (cardiac
  arrest, arrhythmia with a pulse, after ROSC, trauma, child, newborn, breathlessness and shock,
  neurology and toxicology), searchable by name, and each row shows the patient, the number of phases and
  the time it takes. A preview shows the phases and the transitions. A scenario that the connected
  monitors cannot run is listed as not possible and says what it needs (for example defibrillation).
- **Transitions between phases** can be **Automatic** or **Ask**: with **Ask** the control panel
  proposes the move to the next phase and you confirm it.
- **Manual mode** has no tasks and no assessment: you set the rhythm and the vital signs yourself. The
  run screen calls it a **Free run**.
- **A scenario of your own** can be uploaded into this training from a YAML file (**Custom scenario**,
  **Upload a .yaml file**, or drop the file; at most 256 KiB). The app checks the format and lists every
  problem if the file cannot be used (**The file cannot be used**); it does not check the clinical
  content, and the file applies to this training only. The format is described on
  [one page](scenarios/format.md), which also explains how to check a file and gives a prompt for
  writing one with a chat assistant. Three links under the upload lead to that page, to the built-in
  scenarios as patterns and to the prompt.

The scenario can be changed until the run starts.

No clinician has reviewed the built-in scenarios: check them against your local protocol before you
teach with them ([open clinical questions](scenarios/open-questions.md)).

## Connect the monitors

On each tablet or phone, open the participants' address:

- **Scan the QR code** with the camera (press **QR and link** if it is folded), or
- open the **link** that the page shows, or
- open the start page `http://192.168.1.20:3000` and type the **Training code** into the field, then press
  **Connect**.

The device shows **Choose a device** with the models the training can use: the simulated
monitor/defibrillators (MonitorL15, MonitorC3, MonitorD3), the bedside patient monitor (MonitorB8) and the
generic MonitorG1. The participant chooses the model on the device; several monitors, also of
different models, can join one training. A model that cannot run the chosen scenario is greyed with the
reason (`Not available with the chosen scenario: it needs …`).

![MonitorL15 on a tablet showing the monitoring screen of a patient after return of circulation](../apps/web/src/landing/pictures/monitor-l15-device-640.webp)

On the device press its ON button to switch the simulated monitor on. The **Menu** button of the device
page offers **Sound** (on or off), **Change device**, **Home page** and **Leave training**; a participant
who leaves can come back with the code. On the setup page the section **Connect a device** turns into
**Participants' devices** and shows each monitor as it connects, with its state. Up to 8 devices can
join one training at a time and up to 4 control panels (settings of the server).

Sound starts only after a touch: browsers do not play sound before the person has tapped the
page, so the device says `Click anywhere to enable sound` until you tap it once.

## Run the training

1. Press **Open control panel**. The **run screen** shows the phases of the scenario (or the free run),
   the patient's rhythm, the vital signs as faders, and a **dock** at the bottom with **CPR**, the time
   since the last rhythm analysis and the **Run time**.
2. Press **Start run** in the dock. The run time counts from then.
3. Control the patient: change the rhythm (a catalogue of 23 rhythms; every rhythm with a pulse
   brings the vital signs of a healthy adult, 120/80 also at 30/min or 180/min, so set the vital
   signs that fit with the rhythm), the vital signs (at once or as a trend), the sensors and the monitor's settings, and
   follow the phases and tasks of the scenario. The monitors show what the server sends. Changes can
   be made at once or prepared and sent together.
   Under **Advanced** of the rhythm the row **Pacing** sets the current from which a pacer captures and
   whether the captured beats give a pulse (**Mechanical capture**): never in ventricular fibrillation,
   polymorphic VT and pulseless VT, and in asystole and PEA only after you switch it on.
4. Record what the team does that the monitors cannot see with **+ Record an event** (a drug, a call, a
   procedure); it goes into the run record with its time.
5. The run can be paused (**Pause run**) and resumed.

![The run screen of the instructor: the patient's rhythm, the vital signs with their faders, the phases of the scenario and the dock](../apps/web/src/landing/pictures/panel-patient-light-en-1280.webp)

The **More** menu (the ☰ button) holds **Connection QR** (the participants' code, QR code and link again),
**Debriefing**, **Language**, **Units** (mmHg or kPa, °C or °F), the dark or light theme, **About**,
**End run** and **End training**.

## Change the settings of a monitor

In the control panel the chip of the monitor opens the panel **Monitor**. It shows the
**Setup profile** of the monitor; **Edit…** opens the settings, for example the alarm limits or the energies.

- Changes are kept in a profile: save them to the profile, or save and apply them to the monitor, which
  uses them from its next power-on.
- A custom profile belongs to the training in which you made it: every control panel of that training can choose, change and delete it, and no
  other training sees it.
- The built-in profiles do not change. Saving a changed built-in profile asks for a name and makes a
  custom one.
- A profile also sets the language of the monitor screen; every built-in profile has English
  ([Languages](#languages)).

## End the run and read the debriefing

1. Choose **More → End run** and confirm. `The run stops. The training stays open.` The bar then shows
   `Run ended` with the run time and **Open debriefing**.
2. The **Debriefing** shows the key times (to CPR, to the first shock, to adrenaline, to return of
   circulation, and the times of the tasks of the scenario), the results of the tasks by phase, and the
   timeline of the events, either as an **Evaluation** or **Chronological**. You can correct or retract an
   entry, add a note, and record something **later**. **Only A–E** and **Only tasks** narrow the list.
3. Open the debriefing before you end the training. **More → End training** disconnects the
   devices and shows only `The training has ended`; the record stays in the database for
   `SESSION_RETENTION_DAYS` days (30 by default) and is deleted after that. A training also ends by
   itself after 12 hours without activity.

![The debriefing after a run: key times, task results by phase and the timeline of the events](../apps/web/src/landing/pictures/panel-debriefing-light-en-1280.webp)

## Languages

The app, the device screens and the scenarios exist in English, Czech (Čeština) and Ukrainian
(Українська); the Ukrainian texts have not been reviewed by a native speaker and a clinician yet, and the voice
prompts of the monitors are English. The start page and the device picker have a globe button for the language, the control panel has
**More → Language**. Each browser remembers its own choice; without one it uses the language of the
browser.

The screen of a monitor does not follow that choice, except for MonitorG1. MonitorL15, MonitorC3,
MonitorB8 and MonitorD3 show their screen in the language of their setup profile, which is English in
every built-in profile, as a real monitor keeps its own setting. To get a Czech or Ukrainian monitor,
open the chip of the monitor in the control panel, choose **Edit…**, set the field **Language** of the
profile and save and apply it ([Change the settings of a monitor](#change-the-settings-of-a-monitor)).
MonitorG1 has no such field and shows its screen in the language of the participant's own page.

## What is measured about visitors

A server that you start as described above measures nothing about its visitors. The operator of a
server can switch on measurement with an own analytics instance
([Optional analytics](deployment.md#optional-analytics)). **About** then says so under the version
line; without that line nothing is measured.

- **Visits and use of the app.** The instance receives the opened pages, with the training code and
  the control link left out of the addresses, and the use of the controls as named events. With each
  page it also gets the screen size, the language of the browser and the page title, and it derives
  the browser, the kind of device and the approximate location from the request. It gets no typed
  text, and no cookie is set. The app has no switch for this part.
- **Screen recording.** An operator can also record the screens of the pages. **About** then has the
  switch **Screen recording**, which is on. Switching it off stops the recording in this browser from
  the next page load, and the browser remembers it for 365 days. It stops the recording only: visits
  and the use of the app are still measured. The recorder hides the content of the fields you type
  in. Other texts on the screen, such as the names of saved profiles, the training code and the QR
  codes, are hidden only when the operator has set up the masks of the analytics instance as the
  deployment guide describes. The address of a recorded device page can hold the training code.

## When something does not work

| What you see                                                                                                                                                                                  | Cause and what to do                                                                                                                                                                                                                                                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A tablet cannot open the address at all                                                                                                                                                       | It is not on the same network as the computer (a guest Wi-Fi often isolates its devices from each other), the address is wrong, the server is not running, or the computer's firewall blocks the port. Check that the page opens in the computer's own browser by the same address, then allow TCP port 3000 (or your `PORT`) in the firewall of the computer.                      |
| `A tablet cannot open this address …` on the setup page                                                                                                                                       | You opened the app by `localhost` or `127.0.0.1`. Open it by the address of the computer, `http://192.168.1.20:3000` in the example, so that the link and the QR code carry that address.                                                                                                                                                                                           |
| The page opens on a tablet, but the device does not join (it stays on `Joining the training…`, or says `The training server cannot be reached.`), or the control panel stays on `Connecting…` | The origin is not allowed. The address in the browser must be in `PUBLIC_ORIGIN` exactly (scheme, host, port; `http://192.168.1.20:3000` and `http://localhost:3000` are two origins). Add it to `PUBLIC_ORIGIN` in `.env`, stop the server and start it again. A request from a wrong origin is answered `403 Origin not allowed`.                                                 |
| `The app and the server versions do not match. Reload the page.`                                                                                                                              | The page was loaded from an older build. Reload it; after an upgrade reload every device.                                                                                                                                                                                                                                                                                           |
| `This is not a valid training code.`, `No training with this code exists.`, `This training has ended.`                                                                                        | The code is mistyped (it has six characters, no `0`, `O`, `1`, `I` or `L`), belongs to no training, or the training ended. Check the code on the setup page or in **More → Connection QR**.                                                                                                                                                                                         |
| `Too many trainings were started. Wait a moment and try again.`, `Too many attempts. …`                                                                                                       | The server limits how often one address can create trainings and try codes. Wait a minute. If the message stays, you may have reached the limit per hour, `MAX_SESSIONS_PER_IP_PER_HOUR` (20 trainings per address): wait up to an hour, or raise the setting in `.env` and restart the server.                                                                                     |
| `This training has no room for another device of this kind.`                                                                                                                                  | The server refused the join because the training is full: it accepts at most 8 devices at the same time (`MAX_DEVICES_PER_SESSION`). Close a device that is not needed, or raise the setting in `.env` and restart the server.                                                                                                                                                      |
| No sound on a device                                                                                                                                                                          | Tap the screen once (`Click anywhere to enable sound`), check **Menu → Sound** and the volume and mute switch of the tablet. A device opened with the link **Copy without sound** starts muted.                                                                                                                                                                                     |
| `The control link was refused.` or `This page needs the control link.`                                                                                                                        | The link is wrong or belongs to another training, or it lost the part after `#t=`. Open the control panel link that you saved. A training whose control link is lost cannot be reopened.                                                                                                                                                                                            |
| `The training has ended`                                                                                                                                                                      | The training was ended, or 12 hours passed without activity. Create a new training.                                                                                                                                                                                                                                                                                                 |
| `Connection lost. Reconnecting…` on a device, `Connection lost – reconnecting…` in the control panel                                                                                          | The connection to the server is lost, for example while it restarts. Wait: the devices and the control panel connect again by themselves and the training goes on where it was. If a device then shows `Disconnected from the training.` or the control panel asks to reload, the training has ended or the server no longer knows it; reload the page or join again with the code. |
| `The training already has the most control panels.`                                                                                                                                           | A training accepts at most 4 control panels at the same time (`MAX_INSTRUCTORS_PER_SESSION`). Close one that is not needed and open the link again.                                                                                                                                                                                                                                 |
| The server does not start                                                                                                                                                                     | It prints every wrong setting and stops: a missing `PUBLIC_ORIGIN` or `OPENRESUS_DB_PATH`, a folder of the database that does not exist (`mkdir -p data`), or a `WEB_ROOT` that is not the absolute path of a folder with `index.html`.                                                                                                                                             |

With Docker there is no `.env`: a setting is an `--env` of the `docker run` command. To change one,
remove the container (`docker stop -t 20 openresus && docker rm openresus`) and run the command again
with the new value; the data stays in the volume.

If a problem remains, the server log (`docker logs openresus`, or the terminal where `pnpm start`
runs) and the console of the browser (F12) show the error. Report a bug with the issue forms of the
repository, without real patient data and without the control link.
