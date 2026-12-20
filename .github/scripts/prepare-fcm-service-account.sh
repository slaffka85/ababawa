#!/usr/bin/env bash
# Decode and validate a Firebase service-account secret for production FCM.
# Reads FCM_SERVICE_ACCOUNT from the environment and writes JSON to $1.
set -euo pipefail

if [ "$#" -ne 1 ]; then
  echo "Usage: prepare-fcm-service-account.sh <output-json>" >&2
  exit 1
fi

output="$1"
if [ -z "${FCM_SERVICE_ACCOUNT:-}" ]; then
  echo "FCM_SERVICE_ACCOUNT is empty." >&2
  exit 1
fi

umask 077
tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"' EXIT
raw="$tmpdir/raw"
decoded="$tmpdir/decoded.json"

printf '%s' "$FCM_SERVICE_ACCOUNT" | tr -d '\r' >"$raw"
python3 - "$raw" "$decoded" <<'PY'
import base64
import json
import sys
from pathlib import Path

raw = Path(sys.argv[1]).read_text()
trimmed = raw.strip()
if not trimmed:
    raise SystemExit("FCM service account secret is empty.")

if trimmed.startswith("{"):
    text = trimmed
else:
    compact = "".join(trimmed.split())
    try:
        text = base64.b64decode(compact, validate=True).decode("utf-8")
    except Exception as exc:
        raise SystemExit(
            "FCM service account secret must be the JSON file contents or Base64 of that JSON."
        ) from exc

try:
    data = json.loads(text)
except json.JSONDecodeError as exc:
    raise SystemExit("FCM service account secret is not valid JSON.") from exc

if not isinstance(data, dict):
    raise SystemExit("FCM service account secret must be a JSON object.")
if data.get("type") != "service_account":
    raise SystemExit(
        "FCM service account secret must be a Firebase service-account JSON, not google-services.json."
    )
for key in ("project_id", "private_key", "client_email"):
    value = data.get(key)
    if not isinstance(value, str) or not value.strip():
        raise SystemExit(f"FCM service account JSON is missing {key}.")
if "BEGIN PRIVATE KEY" not in data["private_key"]:
    raise SystemExit("FCM service account JSON is missing a PEM private_key.")

Path(sys.argv[2]).write_text(json.dumps(data, indent=2) + "\n")
print(f"Prepared Firebase service account for project {data['project_id']}.")
PY

mv "$decoded" "$output"
chmod 600 "$output"
