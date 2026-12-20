#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SCRIPT="$ROOT/.github/scripts/prepare-fcm-service-account.sh"
fail=0

tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"' EXIT

valid_json="$tmpdir/valid.json"
cat >"$valid_json" <<'EOF'
{
  "type": "service_account",
  "project_id": "ababawa-test",
  "private_key": "-----BEGIN PRIVATE KEY-----\nMIIB\n-----END PRIVATE KEY-----\n",
  "client_email": "firebase-adminsdk@ababawa-test.iam.gserviceaccount.com"
}
EOF

assert_ok() {
  local name="$1"
  local secret="$2"
  local output="$tmpdir/out-$name.json"
  if FCM_SERVICE_ACCOUNT="$secret" "$SCRIPT" "$output" >/dev/null; then
    if python3 - "$output" <<'PY'
import json, sys
from pathlib import Path
data = json.loads(Path(sys.argv[1]).read_text())
assert data["type"] == "service_account"
assert data["project_id"] == "ababawa-test"
PY
    then
      echo "PASS $name"
    else
      echo "FAIL $name wrote unexpected JSON" >&2
      fail=1
    fi
  else
    echo "FAIL $name should succeed" >&2
    fail=1
  fi
}

assert_fail() {
  local name="$1"
  local secret="$2"
  if FCM_SERVICE_ACCOUNT="$secret" "$SCRIPT" "$tmpdir/bad.json" >/dev/null 2>"$tmpdir/err"; then
    echo "FAIL $name should exit non-zero" >&2
    fail=1
  else
    echo "PASS $name"
  fi
}

assert_ok "raw json" "$(cat "$valid_json")"
assert_ok "base64 json" "$(base64 -w0 "$valid_json")"
assert_fail "empty secret" ""
assert_fail "filesystem path" "/opt/abavava/fcm-service-account.json"
assert_fail "google-services json" '{"project_info":{"project_id":"ababawa-test"},"client":[]}'
assert_fail "missing private key" '{"type":"service_account","project_id":"ababawa-test","client_email":"a@b"}'

if [ "$fail" -ne 0 ]; then
  echo "prepare-fcm-service-account tests failed" >&2
  exit 1
fi
echo "All prepare-fcm-service-account tests passed"
