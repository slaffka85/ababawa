#!/usr/bin/env bash
# Classify ABV_FCM_SERVICE_ACCOUNT_FILE secret contents.
# Prints: empty | path | json
set -euo pipefail

value="$(printf '%s' "${FCM_SERVICE_ACCOUNT:-}" | tr -d '\r')"
trimmed="$(printf '%s' "$value" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"

if [ -z "$trimmed" ]; then
  echo empty
  exit 0
fi

case "$trimmed" in
  /*)
    case "$trimmed" in
      *[!A-Za-z0-9._/-]*)
        echo "FCM service account path contains unsupported characters." >&2
        exit 1
        ;;
    esac
    echo path
    exit 0
    ;;
esac

if printf '%s' "$trimmed" | grep -q '^{'; then
  echo json
  exit 0
fi

compact="$(printf '%s' "$trimmed" | tr -d '\n ')"
if printf '%s' "$compact" | grep -Eq '^[A-Za-z0-9+/=]+$'; then
  echo json
  exit 0
fi

echo "FCM service account secret must be a VPS file path or service-account JSON." >&2
exit 1
