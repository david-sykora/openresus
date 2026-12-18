# apps/web

The OpenResus browser app: the landing page, the instructor control panel and the device pages. A
device page (`/d/<CODE>/<device-id>`, for example `/d/ABC123/monitor-l15`) joins the session `<CODE>`
as that device and shows the device scene on its fixed stage, the rectangle of the device art
(ADR 0026).

Run it with `pnpm dev` (Vite on `http://localhost:5173`) next to the server (`pnpm dev:server`,
after copying `.env.example` to `.env`). To train with other devices, use the container image or the
production build instead ("Use it on a local network" in the
[user guide](../../docs/user-guide.md#use-it-on-a-local-network)).

## Trying a device locally

From the repository root, in two terminals:

1. Server, once with the setup and then to start it:

   ```sh
   cp .env.example .env
   mkdir -p data
   pnpm dev:server
   ```

   The server does not create the folder of `OPENRESUS_DB_PATH` (`./data/` in `.env.example`), hence
   `mkdir -p data`. `.env` and `data/` are not committed.

2. Web app:

   ```sh
   pnpm dev
   ```

3. Open `http://localhost:5173` and press **New training**. The landing page creates the training
   and opens its control panel on the setup page (`/control/<sessionId>/setup#t=<instructorToken>`):
   choose a scenario or the manual mode, then **Open control panel**.
4. The section **Connect a device** of the setup page shows the training code, a QR code and the
   link for the participants (`/d/<code>`). The link opens in a new tab; a tablet on the network
   scans the QR code or enters the code on the landing page (field **Training code**, button
   **Connect**). The participant chooses the monitor model on that device; click the ON button of
   the device.
5. Run the session from the control panel (`/control/<sessionId>#t=<token>`): attach the sensors,
   set the rhythm and the vital signs, or follow the scenario. The device shows what the server
   sends.
6. Stop both servers with Ctrl+C when done.

The token is in the URL fragment, so the browser never sends it to a server. Keep the control link
(the panel shows it): without it the session cannot be reopened after the tab is closed.

### How the page reaches the server

`pnpm dev` forwards `/api` and `/socket.io` (with the WebSocket upgrade) to the session server, so
the page and the server share one origin (`src/dev/dev-proxy.ts`, used by `vite.config.ts`).

- The target is `http://127.0.0.1:3000`, the default `HOST` and `PORT` of the server. To use another
  address set `OPENRESUS_DEV_SERVER_URL` in the shell or in `apps/web/.env.local`, for example
  `OPENRESUS_DEV_SERVER_URL=http://127.0.0.1:3100`.
- The proxy keeps the `Origin` of the page, so `PUBLIC_ORIGIN` of the server must be
  `http://localhost:5173` (the value of `.env.example`) and the page must be opened on that address,
  not on `127.0.0.1`.

## Reaching the development server from other devices

`pnpm dev` listens on `localhost` only. To open the web app on a tablet or a second computer, start
it with `pnpm dev --host`: Vite then listens on every interface and prints a `Network:` address (the
option goes to Vite, see `vite --help`). Then:

1. Add the address that the other device opens to `PUBLIC_ORIGIN` in `.env`, with the port 5173:
   `PUBLIC_ORIGIN=http://localhost:5173,http://192.168.1.20:5173` (the address of the computer
   instead of `192.168.1.20`), and restart `pnpm dev:server`. An address that is not in the list is
   refused by the Socket.IO origin check, because the proxy keeps the `Origin` of the page.
2. Open `http://192.168.1.20:5173` on the other device **and** on the computer that runs the
   training, so that the link and the QR code for the participants carry that address and not
   `localhost`.
3. Use the address, not a host name. Vite refuses a request whose host is a name it does not know
   (`Blocked request. This host ("laptop.local") is not allowed`, status 403); an IP address is
   always accepted. A name needs `server.allowedHosts` in `apps/web/vite.config.ts`.

The session server stays on `127.0.0.1:3000` (`HOST` needs no change): the browser never talks to
it directly, only to Vite. A firewall on the computer must let the other device reach port 5173.

## Developer pages and query parameters

The app has four developer routes. No page of the app links to them, but they are part of every
build, like the query parameters below. That is on purpose: the end-to-end journeys and the landing
pictures run against the same production build that is shipped, and the journeys open these routes,
so a second build without them would ship code that no test has run. The routes need no other
server.

| Route                                   | What it shows                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/dev/instructor/<sessionId>#t=<token>` | A few buttons that act as the instructor of a session without the control panel (see _Developer instructor page_ below).                                                                                                                                                                                                      |
| `/dev/layout/<device-id>`               | The device image on the stage of the device (the art rectangle of its layout) with every generated hotspot outlined; the last hotspot event is shown outside the stage. An unknown device ID shows a message.                                                                                                                 |
| `/dev/ui`                               | A gallery of the base components in `src/ui/` (buttons, cards, dialogs and so on).                                                                                                                                                                                                                                            |
| `/dev/twelve-lead`                      | The shared 12-lead view over a 1920 x 1080 stage with a plain placeholder for the device art (the view itself sits outside that stage, as in the device page, ADR 0026), fed with fixed records: `?state=empty` (no record, the default), `?state=list` (two records with the list open), `?state=sheet` (the second record). |

The device page `/d/<CODE>/<device-id>` reads two query parameters:

| Parameter       | Effect                                                                                                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `?sound=off`    | The device starts muted and shows _Sound off_ instead of the hint to unlock the audio; read once, a later change does not unmute it. The control panel offers this link as _Copy without sound_. |
| `?profile=<id>` | The device starts with another setup profile of the same model instead of `factory` (see _Setup profile of a device_).                                                                           |

### Setup profile of a device (OQ-276)

A device page starts with the `factory` profile of its device. After the join the server sends
`applySetupProfile` when the device has a profile of its own or the session has a default profile
for the model (both are chosen in the control panel), and the device switches to it.

For development and the end-to-end tests the query parameter `profile` starts the device with
another profile of the same device. For example,
`http://localhost:5173/d/ABC123/monitor-l15?profile=als-training` shows the SpO2 pleth in channel 2
and the capnogram in channel 3. A profile ID the device does not have shows the message that the
device could not be started. No link or button of the app sets the parameter.

The code is in `src/device-host/` (`DevicePage.tsx` reads the parameter, `device-context.ts` picks
the profile).

### Developer instructor page

A page with a few buttons that act as the instructor of a session, to try a device without the
control panel. It needs the session server behind the same origin as the page, which `pnpm dev`
provides (see _Trying a device locally_ above).

1. Create a session on the landing page (or with `POST /api/sessions`); the control link holds the
   `sessionId` and, after `#t=`, the `instructorToken`.
2. Open `/dev/instructor/<sessionId>#t=<instructorToken>`, for example
   `http://localhost:5173/dev/instructor/123e4567-e89b-42d3-a456-426614174000#t=<token>`. The token
   is in the URL fragment, so the browser never sends it to a server; the page does not store or
   log it. Without a valid session ID and token the page says so and does not connect.
3. Use the buttons:
   - attach or detach each sensor (ECG leads as a 5-wire cable, pads, SpO2 probe, NIBP cuff, CO2
     line, temperature probe);
   - choose a rhythm or a preset from the lists of `/api/rhythms` and `/api/presets` and set or
     apply it;
   - start or stop CPR and patient motion;
   - tell the next shock advisory analysis what to decide (`auto`, `shock`, `noShock`);
   - for a device chosen from the devices that joined the session: connect the therapy cable or
     make it faulty, connect or disconnect the auxiliary power, and set the charge of each battery
     or remove it.

   A button follows the patient snapshots of the server, so it reads _Detach_ while the sensor is
   attached. The last answer of the session is shown at the bottom of the page.

The code is in `src/dev/` (`instructor-link.ts` reads the address, `instructor-client.ts` talks to
the session, `InstructorControls.tsx` and `DeviceControls.tsx` have the buttons) and
`src/routes/DevInstructorPage.tsx`. All texts are in the `common.dev.instructor` catalogue.
