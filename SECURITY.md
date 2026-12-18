# Security policy

## What OpenResus is, and what it is not

OpenResus is a training simulator. It is not a medical device and it must never be used for patient
care ([disclaimer](docs/disclaimer.md)). The session server is meant for a trusted network: a
training room, a school or hospital training network, or a private machine for one instructor.

## Security when you expose it

Before you let other devices reach the server, know what that means.

- **There are no accounts.** Whoever can reach the address can create trainings (the server limits
  how many per client address and hour). Participants join with a six-character training code or a
  link, and whoever knows the code can join that training with a device.
- **The instructor's access is a secret in the control link** (`/control/<id>#t=<token>`). The
  token is 32 random bytes; the browser keeps it for that session and the server stores only its
  hash. Whoever has the link controls the training. Show it only to the instructors; the code, the
  participants' link and the QR code do not carry it.
- **On plain HTTP the token travels unencrypted.** The control panel sends it to the server when it
  connects and with its API requests, so anyone who can watch the network traffic can read it. The
  protection on a training network is the network itself, for example a Wi-Fi network with a
  password.
- **Do not expose it to the internet** without a reverse proxy that you run and trust, that
  terminates TLS and that controls who may connect (TLS, rate limits, access control):
  [`docs/deployment.md`](docs/deployment.md). The server is not hardened for the open internet. It
  limits the size of messages, the number of sessions and devices, and the rate of join attempts,
  and it validates every input, but it is built for a room, not for strangers.
- **What one client can cost the server is bounded.** Each connection may send 20 messages a
  second from a device and 40 from a control panel, with a burst of three seconds; a message over
  that is refused with `rateLimited` and sent again by the client. A connection that sends more
  than 20 invalid, unauthorised or mismatched messages in a minute is closed, and the log of
  refusals stays short (5 lines in 10 seconds, texts cut at 64 characters, at most 10 fields). A
  training records at most 50 000 entries from devices and control panels (ending the training is
  always accepted; the entries the server writes itself, such as those of a running scenario, are
  not counted), and one entry takes at most 50 corrections.
- **Do not enter real patient data.** A training ends after 12 hours without activity. Its record
  (the run events and any names or free text the instructor enters) lives in a SQLite file on the
  machine that runs the server and is deleted `SESSION_RETENTION_DAYS` days (30 by default) after
  the training ends.

Running a training and setting up the network are documented in [`docs/`](docs/README.md).

## Supported versions

Security fixes are made for the latest release (see [`CHANGELOG.md`](CHANGELOG.md)). Older
versions are not patched; update to the latest release.

## Reporting a vulnerability

Report a vulnerability privately, through the private vulnerability reporting of this repository
(the "Security" tab, "Report a vulnerability"). Do not open a public issue or pull request for it,
and do not put details in a discussion.

If you cannot use that form, write a private message to the project on
[Instagram](https://www.instagram.com/openresus.training/) or
[Facebook](https://www.facebook.com/profile.php?id=61586988248593).
Say only that you want to report a vulnerability, without details, and the maintainer will agree with
you on a private way to send them.

Describe what you found, how to reproduce it, the version, and what an attacker could do. You will
get an answer when the maintainer has read the report; the project is run by one maintainer, so
please be patient. When the problem is fixed, the release notes in [`CHANGELOG.md`](CHANGELOG.md)
say so, and you are credited if you wish.

Out of scope: a problem that needs access to the machine that runs the server, a missing hardening
of a server that you exposed to the internet against the advice above, and findings of a scanner
without a way to use them.
