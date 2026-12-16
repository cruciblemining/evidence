#!/bin/sh
# Entrypoint for the evidence-serve image (Dockerfile.source): apply
# EVIDENCE_BASE_PATH to a fresh copy of the app, then run it.
set -e

app_dir="${EVIDENCE_APP_DIR:-/tmp/evidence-app}"
bun /opt/evidence/docker/prepare-app.js /opt/evidence/app "$app_dir"

# No arguments: serve on $PORT (PaaS convention). Non-loopback --host makes
# EVIDENCE_BASIC_USER/PASSWORD mandatory at boot.
if [ "$#" -eq 0 ]; then
	set -- serve --host 0.0.0.0 --no-open --port "${PORT:-3000}"
fi

exec bun "$app_dir/index.js" "$@"
