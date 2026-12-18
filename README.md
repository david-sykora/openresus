# OpenResus

[![Try it on
openresus.com](https://img.shields.io/website?url=https%3A%2F%2Fopenresus.com&label=openresus.com&up_message=online&down_message=offline)](https://openresus.com)
[![Docker image
version](https://img.shields.io/docker/v/openresus/openresus?sort=semver&label=docker&logo=docker&logoColor=white)](https://hub.docker.com/r/openresus/openresus)
[![CI](https://github.com/david-sykora/openresus/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/david-sykora/openresus/actions/workflows/ci.yml?query=branch%3Amain)
[![Test
coverage](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fdavid-sykora%2Fopenresus%2Fbadges%2Fcoverage.json)](https://github.com/david-sykora/openresus/actions/workflows/ci.yml?query=branch%3Amain)
![Platforms: amd64 and arm64](https://img.shields.io/badge/platforms-amd64%20%7C%20arm64-blue)
![Languages: English, Czech,
Ukrainian](https://img.shields.io/badge/languages-EN%20%7C%20CS%20%7C%20UK-blue) [![Licence:
GPL-3.0-only](https://img.shields.io/badge/licence-GPL--3.0--only-blue)](LICENSE)

OpenResus is a free, open-source simulator for resuscitation training that runs in the browser. An
instructor drives one simulated patient from a control panel on a phone, tablet or laptop.
Participants work with simulated patient monitors and defibrillators on their own screens and see
the patient change. It is for instructors, training centres and teams who practise acute care.

OpenResus is a training tool, not a device for real clinical use.

![The run screen of the instructor: the patient's rhythm, the vital signs with their faders, the
phases of the scenario and the dock with the CPR button and the run
time](apps/web/src/landing/pictures/panel-patient-light-en-1280.webp)

## What it does

- **A control panel for the instructor.** One screen shows the phases of the scenario, the patient's
  heart rhythm, the vital signs as faders, the CPR button and the run time. A change reaches the
  monitors at once or as a gradual trend.
- **Simulated monitors for the participants.** Any phone, tablet, laptop or television with a
  browser becomes a monitor. Participants join with a six-character code, a link or a QR code and
  choose one of [five models](#the-simulated-monitors). Several monitors can show the same patient.
- **26 ready-made scenarios.** Cardiac arrest, arrhythmias, care after the return of circulation,
  trauma, children, newborn, breathing, neurology and more. Each is the story of one patient in
  phases, with tasks for the team. You can also run without a scenario, or import your own from a
  file. **No clinician has reviewed the scenarios: check them against your local protocol before
  you teach with them** ([choosing a scenario](docs/user-guide.md#choose-a-scenario-or-none), [open
  clinical questions](docs/scenarios/open-questions.md)).
- **A debriefing.** Every run is recorded. Afterwards you see the key times (for example to CPR and
  to the first shock), the result of each task and a timeline of the events.
- **Three languages.** English, Czech and Ukrainian, in the app, on the monitors and in the
  scenarios. Voice prompts are English. A monitor screen keeps the language of its setup profile,
  English in every built-in profile; MonitorG1 follows the language of the page
  ([user guide](docs/user-guide.md#languages)).

## Quick start

### Use it on openresus.com

The quickest way: there is nothing to install and no account. You need an internet connection and a
current browser; the project tests Chrome and Edge.

1. On the instructor's device open **[openresus.com](https://openresus.com)** and press
   **New training**.
2. Choose a scenario, or stay in **Manual mode** and set the patient yourself.
3. On each participant's device scan the QR code, or open openresus.com, type the six-character
   **Training code** and press **Connect**. Then choose a monitor.
4. Press **Open control panel** and **Start run**. What you change in the panel appears on the
   monitors.
5. At the end choose **More → End run** and open the **Debriefing**.

### Run it yourself

On your own computer or network OpenResus works without the internet once it is installed, and the
record of the trainings stays with you. There are three ways; Docker is the easiest.

Your own copy has no accounts either: everyone who can reach it can create a training. Use it on a
network that you trust, and do not put it on the internet without
[protection in front of it](SECURITY.md#security-when-you-expose-it).

#### 1. With Docker (recommended)

You need only [Docker](https://docs.docker.com/get-docker/). The image works on ordinary computers
(amd64) and on ARM (arm64). Find the address of the computer in your network (`hostname -I` on
Linux, `ipconfig` on Windows), here `192.168.1.20`, and put it into `PUBLIC_ORIGIN`:

```sh
docker run --detach --name openresus --restart unless-stopped \
  --publish 0.0.0.0:3000:3000 \
  --volume openresus-data:/data \
  --env PUBLIC_ORIGIN=http://192.168.1.20:3000 \
  openresus/openresus:latest
```

Open `http://192.168.1.20:3000` on the computer and on every tablet and phone in the same network,
and continue as on openresus.com. `0.0.0.0` lets the other devices in. `PUBLIC_ORIGIN` must be
exactly the address that you type into the browser, otherwise the devices do not connect.

Settings, Docker Compose, backup and upgrade: [`docker/README.md`](docker/README.md).

#### 2. Manually

You need git, Node.js 24 or newer and pnpm 10 (`corepack enable` installs it; Node.js 25 and newer
need `npm install --global corepack` first). Linux is the tested system; on Windows use WSL 2.

```sh
git clone https://github.com/david-sykora/openresus.git && cd openresus
pnpm install
pnpm build && pnpm build:server
mkdir -p data
cat > .env <<ENV
HOST=0.0.0.0
PORT=3000
OPENRESUS_DB_PATH=./data/openresus.sqlite
PUBLIC_ORIGIN=http://192.168.1.20:3000
WEB_ROOT=$PWD/apps/web/dist
ENV
pnpm start
```

Replace `192.168.1.20` with the address of your computer and open `http://192.168.1.20:3000` on
every device. The server runs until you press Ctrl+C.

#### 3. On a Raspberry Pi

For a room without any network: a Raspberry Pi 4 becomes a box that opens its own Wi-Fi, runs
OpenResus and shows it on a connected display. Tablets join its Wi-Fi and need no internet.

There is no ready-made image to download, because your Wi-Fi name, password and country are built
into it. You build it on a Linux computer with Docker, git and about 20 GB of free disk space:

1. Clone this repository and copy `rpi/local.env.example` to `rpi/local.env`. Fill in the name,
   password and country of the Wi-Fi and the path of your public SSH key.
2. Run `rpi/build.sh`. The finished image is in `rpi/out/`.
3. Write it to a microSD card of 16 GB or more, put the card into the Pi and switch it on.
4. Connect a tablet to the Wi-Fi of the Pi and open `http://openresus.local` or `http://10.42.0.1`.

Every step in detail, and what to do when one fails: [`rpi/README.md`](rpi/README.md).

## The simulated monitors

Four models follow the behaviour of common classes of devices. MonitorG1 is a generic monitor of our
own design. The pictures are our own drawings and the names are neutral; short screen labels and
messages follow the wording of the device class, so that skills carry over. The project is not
affiliated with any manufacturer.

<table>
  <tr>
    <td align="center" valign="top" width="50%">
      <img src="apps/web/src/landing/pictures/monitor-l15-device-1280.webp" alt="MonitorL15 with ECG, SpO2 and CO2 curves on a dark screen, the therapy keys and a speed dial" width="100%"><br>
      <b>MonitorL15</b><br>Monitor/defibrillator
    </td>
    <td align="center" valign="top" width="50%">
      <img src="apps/web/src/landing/pictures/monitor-c3-device-1280.webp" alt="MonitorC3 with its screen, softkeys and jog dial" width="100%"><br>
      <b>MonitorC3</b><br>Monitor/defibrillator with a jog dial and softkeys
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%">
      <img src="apps/web/src/landing/pictures/monitor-d3-device-1280.webp" alt="MonitorD3 with its screen and mode knob" width="100%"><br>
      <b>MonitorD3</b><br>Compact monitor/defibrillator with a mode knob
    </td>
    <td align="center" valign="top" width="50%">
      <img src="apps/web/src/landing/pictures/monitor-b8-device-1280.webp" alt="MonitorB8 with ECG, pleth and CO2 curves, parameter windows and the menu bar" width="100%"><br>
      <b>MonitorB8</b><br>Bedside patient monitor with a 19-inch touch display
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" colspan="2">
      <img src="apps/web/src/landing/pictures/monitor-g1-device-1280.webp" alt="MonitorG1, one light touch screen with the vital signs and the blocks for defibrillation and pacing" width="50%"><br>
      <b>MonitorG1</b><br>One simple touch screen, also for a phone held upright
    </td>
  </tr>
</table>

| Model      | Monitoring                                               | Therapy                                           | Good to know                                         | Built-in scenarios                                                   |
| ---------- | -------------------------------------------------------- | ------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------- |
| MonitorL15 | ECG, 12-lead ECG, SpO2, CO2, blood pressure              | AED, manual defibrillation, cardioversion, pacing | Metronome and voice prompts                          | all 26                                                               |
| MonitorC3  | same as MonitorL15                                       | same as MonitorL15                                | Metronome and voice prompts                          | all 26                                                               |
| MonitorD3  | ECG, SpO2, CO2, blood pressure                           | AED, manual defibrillation, cardioversion, pacing | Full alarm system; voice prompts are shown as text   | 10 of 26, without those that wait for a 12-lead ECG                  |
| MonitorB8  | ECG, 12-lead ECG, SpO2, CO2, blood pressure, temperature | none                                              | Full alarm system; some sounds are silent, see below | 17 of 26, without those that wait for a shock, an analysis or pacing |
| MonitorG1  | ECG, SpO2, CO2, blood pressure                           | manual defibrillation, cardioversion, pacing      | No sounds and no alarms                              | 10 of 26, without those that wait for a 12-lead ECG or an analysis   |

On MonitorB8 the alarm tones and the tone after a blood pressure measurement sound. The beep with
every heart beat or pulse, the touch click, the start-up tone, the power-failure tone and the
reminder while the alarm audio is off are silent.

Not simulated yet: the alarms of MonitorL15 and MonitorC3, invasive pressures, temperature on the
monitor/defibrillators, trends and printing. A key or menu row that does nothing yet shows
`Not Implemented`.

## How it works

One server holds the simulated patient and the scenario and records every event. The control panel
and the monitors are web pages connected to it, so all screens show the same patient at the same
moment. OpenResus is written in TypeScript (Fastify and Socket.IO on the server, SolidJS in the
browser) and keeps its data in one SQLite file. Each monitor is a separate module, so a new one can
be added. The behaviour of every monitor is written down as a list of requirements, and automated
tests check them.

## More information

You do not need these to start a training.

| If you want to                                  | Read                                                                   |
| ----------------------------------------------- | ---------------------------------------------------------------------- |
| run a training step by step, or solve a problem | [User guide](docs/user-guide.md)                                       |
| run a server for other people, with HTTPS       | [Deployment](docs/deployment.md)                                       |
| write your own scenario                         | [Scenario guide](scenarios/README.md)                                  |
| see what changed and what may come              | [Changelog](CHANGELOG.md), [ideas](docs/ideas.md)                      |
| report a bug, change the code or add a monitor  | [Contributing](CONTRIBUTING.md), [code of conduct](CODE_OF_CONDUCT.md) |
| report a security problem                       | [Security policy](SECURITY.md)                                         |
| find any other document                         | [Index of the documentation](docs/README.md)                           |

## Licence

[GPL-3.0-only](LICENSE). Copyright (C) 2026 David Sykora.
