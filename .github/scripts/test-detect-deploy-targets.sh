#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SCRIPT="$ROOT/.github/scripts/detect-deploy-targets.sh"
fail=0

assert_plan() {
  local name="$1"
  shift
  local expected="$1"
  shift
  local actual
  actual="$("$SCRIPT" "$@" | tr '\n' ' ' | sed 's/[[:space:]]*$//')"
  if [ "$actual" != "$expected" ]; then
    echo "FAIL $name" >&2
    echo "  expected: $expected" >&2
    echo "  actual:   $actual" >&2
    fail=1
  else
    echo "PASS $name"
  fi
}

tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"' EXIT

printf '%s\n' 'src/main/java/App.java' 'pom.xml' >"$tmpdir/api.txt"
printf '%s\n' 'web/src/App.tsx' 'web/Dockerfile' >"$tmpdir/web.txt"
printf '%s\n' 'docs/DEPLOYMENT.md' 'README.md' 'android/app/build.gradle' >"$tmpdir/docs.txt"
printf '%s\n' 'compose.prod.yaml' >"$tmpdir/infra.txt"
printf '%s\n' 'src/main/resources/application.yml' 'web/package.json' >"$tmpdir/api-web.txt"
printf '%s\n' 'unexpected-root-file.txt' >"$tmpdir/unknown.txt"
printf '%s\n' '.github/workflows/deploy-vps.yml' >"$tmpdir/workflow.txt"
printf '%s\n' '.github/workflows/ci.yml' >"$tmpdir/ci.txt"
printf '%s\n' '.github/workflows/android-apk.yml' 'android/app/build.gradle' >"$tmpdir/android-apk.txt"
: >"$tmpdir/empty.txt"

assert_plan "api paths" \
  "api=true web=false coturn=false infra=false full=false skip=false reason=deploying changed components" \
  --files-from "$tmpdir/api.txt"

assert_plan "web paths" \
  "api=false web=true coturn=false infra=false full=false skip=false reason=deploying changed components" \
  --files-from "$tmpdir/web.txt"

assert_plan "docs only" \
  "api=false web=false coturn=false infra=false full=false skip=true reason=only non-deployable paths changed" \
  --files-from "$tmpdir/docs.txt"

assert_plan "compose is full" \
  "api=true web=true coturn=true infra=true full=true skip=false reason=compose, workflow, or infra paths changed; full deploy" \
  --files-from "$tmpdir/infra.txt"

assert_plan "api and web" \
  "api=true web=true coturn=false infra=false full=false skip=false reason=deploying changed components" \
  --files-from "$tmpdir/api-web.txt"

assert_plan "unknown falls back to full" \
  "api=true web=true coturn=true infra=true full=true skip=false reason=shared or unclassified paths changed; full deploy" \
  --files-from "$tmpdir/unknown.txt"

assert_plan "deploy workflow is full" \
  "api=true web=true coturn=true infra=true full=true skip=false reason=compose, workflow, or infra paths changed; full deploy" \
  --files-from "$tmpdir/workflow.txt"

assert_plan "ci workflow is ignored" \
  "api=false web=false coturn=false infra=false full=false skip=true reason=only non-deployable paths changed" \
  --files-from "$tmpdir/ci.txt"

assert_plan "android apk workflow is ignored" \
  "api=false web=false coturn=false infra=false full=false skip=true reason=only non-deployable paths changed" \
  --files-from "$tmpdir/android-apk.txt"

assert_plan "empty change list skips" \
  "api=false web=false coturn=false infra=false full=false skip=true reason=no changed paths detected" \
  --files-from "$tmpdir/empty.txt"

assert_plan "dispatch all" \
  "api=true web=true coturn=true infra=true full=true skip=false reason=manual full deploy" \
  --dispatch --target all

assert_plan "dispatch custom web" \
  "api=false web=true coturn=false infra=false full=false skip=false reason=manual custom deploy" \
  --dispatch --target custom --web true

assert_plan "dispatch custom infra keeps image flags" \
  "api=false web=false coturn=false infra=true full=false skip=false reason=manual custom deploy" \
  --dispatch --target custom --infra true

assert_plan "dispatch auto uses files" \
  "api=true web=false coturn=false infra=false full=false skip=false reason=manual auto: deploying changed components" \
  --dispatch --target auto --files-from "$tmpdir/api.txt"

if "$SCRIPT" --dispatch --target custom >/dev/null 2>"$tmpdir/custom-empty.err"; then
  echo "FAIL custom with no components should exit non-zero" >&2
  fail=1
else
  echo "PASS custom with no components fails"
fi

if [ "$fail" -ne 0 ]; then
  echo "detect-deploy-targets tests failed" >&2
  exit 1
fi
echo "All detect-deploy-targets tests passed"
