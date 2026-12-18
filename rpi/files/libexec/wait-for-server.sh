#!/bin/sh
# Waits until the OpenResus server answers http://localhost/api/health, for at most 90 seconds
# (PI-08). kiosk.service runs it before it starts the browser. A failure makes systemd restart the
# kiosk service, which waits again, so the kiosk recovers when the server comes back.
url="http://localhost/api/health"
waited=0
while [ "$waited" -lt 90 ]; do
  if curl --fail --silent --max-time 2 --output /dev/null "$url"; then
    exit 0
  fi
  sleep 1
  waited=$((waited + 1))
done
echo "wait-for-server: $url did not answer within 90 s" >&2
exit 1
