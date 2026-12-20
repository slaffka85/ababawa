#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SCRIPT="$ROOT/.github/scripts/classify-fcm-secret.sh"
fail=0

assert_kind() {
  local name="$1"
  local secret="$2"
  local expected="$3"
  local actual
  if actual="$(FCM_SERVICE_ACCOUNT="$secret" "$SCRIPT")"; then
    if [ "$actual" = "$expected" ]; then
      echo "PASS $name"
    else
      echo "FAIL $name expected $expected got $actual" >&2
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
  if FCM_SERVICE_ACCOUNT="$secret" "$SCRIPT" >/dev/null 2>"$tmpdir/err"; then
    echo "FAIL $name should exit non-zero" >&2
    fail=1
  else
    echo "PASS $name"
  fi
}

tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"' EXIT

assert_kind "empty" "" "empty"
assert_kind "vps path" "/opt/abavava/fcm-service-account.json" "path"
assert_kind "json" '{"type":"service_account"}' "json"
assert_kind "base64" "eyJ0eXBlIjoic2VydmljZV9hY2NvdW50In0=" "json"
assert_fail "relative path" "fcm-service-account.json"
assert_fail "path with spaces" "/opt/abavava/fcm service.json"

if [ "$fail" -ne 0 ]; then
  echo "classify-fcm-secret tests failed" >&2
  exit 1
fi
echo "All classify-fcm-secret tests passed"
