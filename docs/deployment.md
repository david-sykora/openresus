# Deployment: running the server behind a reverse proxy

For the person who runs the server for other people over a network that is not a single room: a
school, a training centre, a team. One computer and a few tablets need no proxy: read the
"Use it on a local network" in the [user guide](user-guide.md#use-it-on-a-local-network) instead.

OpenResus is a training tool and not a medical device. It has no accounts: whoever reaches the
server can create trainings, and whoever has the link of the instructor controls that training. Read
"Security when you expose it" in [`SECURITY.md`](../SECURITY.md#security-when-you-expose-it).

**Do not expose the server to the internet without a proxy that terminates TLS and controls who may
connect.**

## What runs

One process, `node dist/server/bin/main.mjs` (`pnpm start`), serves the pages of the web app, the
REST API under `/api` and Socket.IO under `/socket.io` on one port. The only other thing it needs is
the SQLite file `OPENRESUS_DB_PATH`. There is no separate database server, queue or file store. The
preferred way to run it is the published container image, which holds exactly this process
([`docker/README.md`](../docker/README.md)).

Run exactly one process. The running patient, the connected devices and the scenario state live in
the memory of the process; two copies behind a load balancer would not see each other's trainings.

The proxy in front of it has to:

- terminate TLS;
- forward HTTP to the port;
- forward `/socket.io/`, both the HTTP long polling that Socket.IO starts with and the WebSocket
  upgrade that follows;
- keep the `Origin` and `Host` headers;
- leave a connection open that is idle for a while (the nginx example sets an hour).

## The settings of the server behind a proxy

Put the server on the loopback address, so that only the proxy can reach it, and tell it who the
browsers are and that a proxy is in front. With Docker (recommended), for a proxy on the same
machine:

```sh
docker run --detach --name openresus --restart unless-stopped \
  --log-opt max-size=10m --log-opt max-file=3 \
  --publish 127.0.0.1:3000:3000 \
  --volume openresus-data:/data \
  --env PUBLIC_ORIGIN=https://openresus.example.org \
  --env TRUST_PROXY=1 \
  openresus/openresus:latest
```

The image sets the other variables itself. `HOST` stays `0.0.0.0` inside the container; the loopback
address of `--publish` is what keeps other machines out.

Without the container, the same settings are:

```sh
HOST=127.0.0.1
PORT=3000
OPENRESUS_DB_PATH=/var/lib/openresus/openresus.sqlite
WEB_ROOT=/opt/openresus/apps/web/dist
PUBLIC_ORIGIN=https://openresus.example.org
TRUST_PROXY=1
```

- `PUBLIC_ORIGIN` is the address that the browsers open at the proxy, exactly as typed: scheme, host
  and, if it is not 443, the port, no path (`https://openresus.example.org`, or
  `https://openresus.example.org:8443`). Several origins are separated by commas. No other origin
  passes CORS and the Socket.IO origin check: a page opened on any other address does not connect
  (`403 Origin not allowed`). When every origin is `https:` the server tells browsers to upgrade
  insecure requests; on any `http:` origin it does not.
- `TRUST_PROXY` is the number of proxies between the browser and the server whose `X-Forwarded-For`
  header is believed: `1` for one proxy, `2` for two, `false` for none. The server uses it to tell
  clients apart for the rate limits (trainings per hour, join attempts).
  - `false` behind a proxy: every client has the proxy's address and shares one limit.
  - A number without a proxy: a client can write any address into the header and get around the
    limits.
  - `1`: the server takes the last entry of the header, the one that your proxy added, so the proxy
    must append the address it saw (both examples do).
- `HOST=127.0.0.1` (with Docker, the address in `--publish`) means that the proxy runs on the same
  machine as the server. If the proxy is on another machine, listen on the address of the network
  between them instead, and let only the proxy reach the port (a firewall rule; Docker's own rules
  can bypass a host firewall such as `ufw`).

Two more things to plan for:

- The server answers with `Strict-Transport-Security: max-age=31536000; includeSubDomains`: a
  browser that has opened the page over HTTPS refuses plain HTTP for that host name and its
  subdomains for a year. Give OpenResus a host name of its own and do not serve plain HTTP on its
  subdomains.
- The container restarts by itself (`--restart unless-stopped`) and runs as a user of its own.
  Without it, run the server as a service that restarts it, as its own user without a login, with a
  folder that only it may write for the database.
  [`rpi/files/systemd/openresus.service`](../rpi/files/systemd/openresus.service) is a worked
  example of such a unit with its environment file (`rpi/files/openresus/server.env`). After
  `SIGTERM` the server stops accepting connections and exits within about 10 seconds, so allow 20
  seconds before a kill (`docker stop -t 20`). A restart is transparent to the clients: the devices
  and the control panels connect again by themselves and go on with the training.
- The logs of the container are rotated (`--log-opt max-size=10m --log-opt max-file=3`, the
  `logging` block of [`docker/compose.example.yaml`](../docker/compose.example.yaml)), so a busy
  instance does not fill the disk.

## Proxy examples

**These examples are not run in CI.** They were tried by hand once, in this shape, with the stable
nginx (1.30) and Caddy 2 and a self-signed certificate: a page, `GET /api/health`, a Socket.IO
connection that upgraded to a WebSocket and a connection with a wrong `Origin` that was refused. The
files as they stand here were checked with `nginx -t` and `caddy validate`. Adapt names, paths and
the allowed network to your site, and test them before a training.

Both go with the server settings above: `PUBLIC_ORIGIN=https://openresus.example.org` and
`TRUST_PROXY=1`.

### Example 1: nginx with a certificate

`/etc/nginx/conf.d/openresus.conf`, for the host name `openresus.example.org` and a certificate from
your certificate authority (here the paths of Let's Encrypt, which `certbot` writes):

```nginx
# The header "Connection: upgrade" only for a WebSocket request.
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 80;
    server_name openresus.example.org;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    http2 on;   # needs nginx 1.25.1 or newer; remove the line for an older one
    server_name openresus.example.org;

    ssl_certificate     /etc/letsencrypt/live/openresus.example.org/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/openresus.example.org/privkey.pem;

    # Who may connect: the training network only. Remove both lines for an open site (see the warning
    # above), or replace them with the access control of your site.
    allow 192.168.1.0/24;
    deny  all;

    # The largest request is an uploaded scenario file (a file of 256 KiB at most; the server takes
    # a request body of 384 KiB for it).
    client_max_body_size 1m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        # Appends the address nginx saw: the server reads the last entry (TRUST_PROXY=1).
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        # The WebSocket upgrade of /socket.io/.
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        # A WebSocket is idle between messages: do not close it after the default 60 seconds.
        proxy_read_timeout 1h;
        proxy_send_timeout 1h;
    }
}
```

`nginx -t` checks the file, `systemctl reload nginx` applies it. `Origin` is passed on unchanged,
which is what the server needs.

### Example 2: Caddy

Caddy gets a certificate by itself for a public host name, forwards the WebSocket upgrade without
further settings and sets `X-Forwarded-For`. `/etc/caddy/Caddyfile`:

```caddyfile
openresus.example.org {
	# Who may connect: the training network only. Remove the two lines for an open site (see the
	# warning above), or replace them with the access control of your site.
	@outside not remote_ip 192.168.1.0/24
	respond @outside "Forbidden" 403

	reverse_proxy 127.0.0.1:3000
}
```

`caddy validate --config /etc/caddy/Caddyfile` checks the file, `systemctl reload caddy` applies it.

A name that exists only on your network has no public DNS, so no public authority gives it a
certificate. Let Caddy make one from its own authority with `tls internal` inside the site block.
Each device must then trust that authority (its root certificate is in Caddy's data folder), or the
browser warns on every device.

## Optional analytics

OpenResus can report visits to an [Umami](https://umami.is) instance that you run yourself (MIT
licence; [ADR 0034](adr/0034-optional-third-party-analytics.md)). It is off unless you switch it on,
and nothing of it exists on the page while it is off: no code is downloaded, no other address is
contacted, nothing is stored and no notice is shown. The Raspberry Pi appliance never has it (it is
offline, ADR 0025), and the container image sets none of the variables.

### Switching it on

```sh
ANALYTICS_SCRIPT_URL=https://analytics.example.org/script.js
ANALYTICS_WEBSITE_ID=00000000-0000-4000-8000-000000000000
ANALYTICS_RECORDER_URL=https://analytics.example.org/recorder.js
```

| Variable                 | Meaning                                                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ANALYTICS_SCRIPT_URL`   | The tracker script of your instance, an `http:` or `https:` address (use `https:`).                                                                    |
| `ANALYTICS_WEBSITE_ID`   | The id of the website you created there (a UUID).                                                                                                      |
| `ANALYTICS_RECORDER_URL` | Optional. The recorder script for session replay, on the same origin as the tracker. Needs the other two. Without it there is no replay and no switch. |

- The first two go together: both set means on, neither means off. One of them alone stops the
  server at start with a message that names the variable, and so does a variable that is set but
  empty. Unset a variable to leave it out.
- Changes apply after a restart. Remove the variables and restart to switch it off again.

While it is on:

- The page learns what is on from `GET /api/client-config` (public, never cached) and inserts the
  scripts at run time from your instance. The scripts are never bundled with OpenResus or served
  from its origin.
- The Content Security Policy gains one origin, the one of `ANALYTICS_SCRIPT_URL`, in `script-src`
  and `connect-src`, and nothing else; without the variables the policy is unchanged. Do not let a
  reverse proxy add a stricter policy of its own on top, or the scripts are blocked.
- The header `Cross-Origin-Resource-Policy` is `same-site` instead of `same-origin`, so that the
  replay player of your instance can load the device pictures of a recording. That works only when
  the instance runs on the same site as OpenResus (for example `analytics.example.org` next to
  `example.org`); on another site the replay shows the screens without the pictures.

### What is measured

- Page views of the landing page, the device picker, the device pages, the setup, the control panel
  and the developer pages (`/dev/...`), with the addresses masked ("What never leaves the browser").
- The events of a training ("Events of a training").
- With each page view the tracker also sends the screen size, the language of the browser and the
  page title; the instance derives the browser, the kind of device and the approximate location
  from the request.
- With `ANALYTICS_RECORDER_URL`, the session replay.

### Replay runs without asking

There is no consent bar. The recorder runs by default on every page, the device pages of the
participants included.

A visitor can switch the recording off in the About dialog, with the switch "Screen recording",
which is on:

- Switching it off stores the refusal in the browser for 365 days. With a stored refusal the browser
  requests nothing of the recorder after the next page load. A recorder that already runs cannot be
  unloaded, so the dialog asks for a reload.
- The refusal stops the recording only. Page views and events are still measured.
- Switching it on again removes the refusal.
- If the browser blocks its storage or has no room for it, the refusal cannot be stored and
  switching off lasts only until the page is reloaded.

The About dialog says that the instance measures visits and the use of the app and records the
screen, without cookies, and that the content of the fields one types in is hidden. Without a
recorder it says that it measures visits and the use of the app without cookies, and there is no
switch.

### Events of a training

The app also reports what the people in a training do, so that you can see how the platform is used
and put one training together from its start. The events
are a copy of the messages the app sends to its own server, taken after the message passed its
protocol schema. Nothing is sent by the server, and the developer pages (`/dev/...`) send no events.
Every event goes through `window.umami.track`, so the hook of the tracker masks it like a page view.

| Event name            | Sent when                                                                                                                     | Properties                                |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `instructor:<type>`   | the control panel sends an instructor command, for example `instructor:setRhythm`, `instructor:startRun`, `instructor:endRun` | the allowed fields of the command         |
| `instructor:locale`   | the instructor changes the language of the scenario after the join                                                            | `locale`                                  |
| `device:<type>`       | a device reports an action, for example `device:defibrillate`, `device:pacingChanged`, `device:powerChanged`                  | the allowed fields of the action          |
| `device-event:<type>` | a device writes an entry of the event log                                                                                     | the allowed fields of the entry's payload |
| `training-created`    | a training was created on the landing page (after the server answered)                                                        | none                                      |
| `instructor-joined`   | the control panel joined its training for the first time                                                                      | none                                      |
| `device-joined`       | a device page joined its training for the first time                                                                          | `deviceId` (the model)                    |
| `device-left`         | a device page left the training on purpose: Change device, Home page or Leave training in its menu                            | none                                      |

`<type>` is the `type` of the protocol message, so a new command, action or entry shows up by
itself; its properties are decided by the allowlist below. A reconnect is not a join and sends
nothing, and neither do `device:status`, the time synchronisation and the answers of the server. An
event name is at most 50 characters, which Umami's limit asks for, and a test checks every name the
protocol can produce.

### Properties

One module (`property-allowlist.ts`) lists every field of the protocol messages as allowed or
excluded. A test walks the three message unions (`InstructorCommandSchema`, `DeviceActionSchema`,
`EventLogEntrySchema`) and the language announcement and fails for a field that is in neither list,
so a new field is a decision of the person who adds it.

- A property is sent only when its key is allowed and its value is a boolean, a finite number or a
  short identifier text: letters, digits and `. _ : -`, at most 64 characters (catalogue keys,
  units, modes).
- A field one level down is named with a dot (`vitals.hr`, `outcome.kind`). A deeper level, a list,
  free text and every other value is dropped.
- At most 20 properties go with an event, in the order of their names.

Besides the fields of the message the sink adds:

- `role`: `instructor` for the control panel (the landing page that creates a training included) and
  `participant` for a device page.
- `trainingRef`: the first 16 lower-case hexadecimal characters of the SHA-256 of
  `openresus-training:` and the session id, computed in the browser with Web Crypto. The instructor
  and every device of one training have the same reference, another training has another, and the
  session id cannot be computed back from it, so it cannot be used to join a training. A page
  without Web Crypto (an `http:` page that is not `localhost`) leaves it out.
- `count`: the number of events of the same name that were sent as one ("Many events at once"), only
  when more than one.

### Many events at once

A fader drag or a held key would send hundreds of events, so:

- Events of the same name that follow each other within one second are sent as one event, one second
  after the last, with the properties of the last and the `count` of them.
- Different names are never joined, and they are sent in the order of their first event.
- A lifecycle event is sent at once.
- When the page is hidden or closed, what still waits is sent.
- Until the tracker script has run, at most 100 events wait and the oldest is dropped first. A
  script that is missing or blocked costs the events and never an error in the app.

### Follow one training

1. In Umami open **Events** of your website and choose any event of the training, for example
   `training-created` or `instructor-joined`.
2. Read its `trainingRef` property.
3. Filter the event data by that value (`trainingRef` is `<value>`). The list shows the events of
   the instructor and of every device of that training, with their `role`, ordered by time, from the
   start.

Without a filter the property is a breakdown: its values are the trainings.

### Overviews you can build

These are settings of your Umami instance; OpenResus creates none of them.

- Trainings per day: the count of the event `training-created`, by day.
- Scenarios used: the event `instructor:selectScenario`, breakdown by its property `scenarioId`.
- The models in use: the event `device-joined`, breakdown by `deviceId`.
- The languages in use: the event `instructor:locale`.
- Share of trainings that reach the end of a run: a funnel (a report of type funnel) with the steps
  `training-created`, `device-joined` and `instructor:endRun`. Umami follows one visitor's session
  through a funnel, and the instructor and the devices are different browsers, so the step
  `device-joined` counts only when the same browser did it. For the instructor's own path use
  `training-created`, `instructor-joined`, `instructor:startRun` and `instructor:endRun`, and count
  the devices of a training by the events `device-joined` filtered by its `trainingRef`.

`training-created` has no properties at all: when a training is created it has no scenario and no
model yet, so it carries neither, and the language of the page is not sent with it either.

### What never leaves the browser

- **Addresses.** The tracker's hook (`beforeSend`, set as `data-before-send`) removes the fragment
  and the query of every address (the tracker is also told to exclude both) and rewrites the paths
  `/d/:code`, `/d/:code/:deviceId`, `/control/:sessionId` and `/control/:sessionId/setup` (and
  `/dev/instructor/:sessionId`). A payload that still holds a token, a session id or a session code
  is not sent.
- **Free text and secrets.** No event carries free text (notes, labels, drug doses, names of files
  or devices), a session id, a session code, an instructor token or the id of a device instance: the
  allowlist ("Properties") excludes them.
- **The instructor token.** The instructor link carries the token in its fragment. The scripts are
  inserted only after the app has removed the fragment from the address, so neither script has ever
  seen it. "New training" on the landing page does not put the token into an address either: it
  stores it in the tab and opens `/control/<id>/setup` without a fragment, so the scripts that run
  on the landing page never see it.

Three things do leave it, and need your care:

- **Keys that a scenario author chooses.** The properties `scenarioId`, `phaseId`, `fromPhaseId`,
  `toPhaseId`, `checklistId`, `criterionId` and a custom `categoryId` are the keys of the catalogue
  for a built-in scenario; for a scenario you imported from a file they come from that file. They
  are limited to lower-case words joined by hyphens (at most 64 characters, so no sentence), but an
  author could still put a name in one of them. Such keys should not hold names: tell the authors of
  your scenario files, and treat the recordings and these events with the same care.
- **Addresses in a recording.** The recorder records the address of the page by itself and has no
  hook, so a recording of a page shows `/d/<code>` or `/control/<session id>` as the browser has it.
  The code only joins a training that is running, and the id gives no access without the token;
  treat the recordings as you treat the codes.
- **What the replay shows, until you set the masks.** The app marks what the replay must leave out,
  but the recorder reads its masking from the server, not from the page, so you must set it there
  (step 3 of "Set up your Umami instance"). The marks are:
  - `data-analytics-block`: the instructor link, its copy button, every QR code and the PIN field of
    a device;
  - `data-analytics-mask`: session codes and what a user types, that is notes, annotations,
    corrections, drug names, profile names, checklist notes, the names of imported files, the
    session code field of the landing page, the scenario and settings search fields and every
    free-text field of the device settings forms.

### Which Umami version

Use **2.18.0 or later**, and **3.2.0 or later** when you set `ANALYTICS_RECORDER_URL` (replay). Pin
the version you run and upgrade it on purpose.

OpenResus puts the masking on the tracker script as attributes:

| Attribute             | In Umami from |
| --------------------- | ------------- |
| `data-before-send`    | 2.18.0        |
| `data-exclude-hash`   | 2.16.0        |
| `data-exclude-search` | 2.11.0        |
| `data-host-url`       | 2.0.0         |

`data-before-send` is the hook that masks every address and drops a payload that holds a token or a
code. On an instance older than 2.18.0 it is never called, so the addresses would arrive unmasked:
**do not use an older instance.** OpenResus also sets `window.umamiConfig` (read from 3.5.0).

### Set up your Umami instance

Do this before you put the instance on the internet:

1. Change the default login (`admin` and its default password) at the first start.
2. Set `DISABLE_TELEMETRY=1` in its environment, and pin the image of Umami and of its PostgreSQL by
   tag or digest, so that an upgrade is your decision.
3. In the settings of the website, under replays, switch them on and set:
   - **mask level** `strict` (recommended, because the recording starts without a question;
     `moderate` at least);
   - **block selector** `[data-analytics-block], [data-analytics-mask]`;
   - the **maximum duration** of a recording (for example 10 minutes) and a sample rate you are
     comfortable with.

   Without these settings the recorder hides only what is typed into fields; saved names, the
   training codes and the QR codes are visible in a recording.

4. Put the instance behind HTTPS and give OpenResus the `https:` address; the browser loads mixed
   content from an `http:` instance only on an `http:` page.

### Privacy

The tracker sets no cookie and stores no IP address: Umami derives a rotating hash from the visit
and forgets the address. Replay is the one measurement that records what the visitor does on the
screen; it runs without asking and can be switched off in About.

Whether this is enough where you operate (a notice, a consent, a retention period), what to tell
your users and how long to keep the data is your decision as the operator of the instance. OpenResus
gives you the notice, the opt-out and the masks.

## Backup

The database is one SQLite file, `OPENRESUS_DB_PATH`. It is in WAL mode, so `-wal` and `-shm` files
lie next to it while the server runs. It holds the trainings, their run records and the setup
profiles, nothing else; the scenarios are in the build. A training is short-lived data, and ended
trainings are deleted after `SESSION_RETENTION_DAYS` days.

To back up:

1. Stop the server (`SIGTERM`, `systemctl stop`, `docker stop`). A copy of the file made while the
   server runs can be inconsistent.
2. Copy the file to a safe place, and the `-wal` and `-shm` files if they are still there.
3. Start the server.

To restore, stop the server, put the file back and start it.

## Upgrade

1. Back up the database (above).
2. Get the new version: for the container `docker pull openresus/openresus:latest`; from source
   `git pull` (or `git checkout <tag>`), then `pnpm install`, `pnpm build` and `pnpm build:server`.
3. Restart the server; a container is removed and started again from the new image ("Upgrade" in
   [`docker/README.md`](../docker/README.md#upgrade)). When it starts it applies the migrations of
   the database that are still missing, each in a transaction. A database that a newer version has
   written is refused by an older one, so to go back restore the backup together with the old build.
4. Reload the pages on every device: an older page that talks to a newer server shows
   `The app and the server versions do not match. Reload the page.`

After a plain restart the devices and the control panels connect again by themselves; reload the
pages only after an upgrade.

Changes of the settings (`.env`, the environment file, the container variables) apply after a
restart. [`CHANGELOG.md`](../CHANGELOG.md) says what changed in each version.
