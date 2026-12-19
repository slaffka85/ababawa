#!/usr/bin/env bash
# Classify changed paths into production deploy targets.
# Used by .github/workflows/deploy-vps.yml and local tests.
set -euo pipefail

usage() {
  cat <<'EOF'
Usage:
  detect-deploy-targets.sh --files-from <path|->
  detect-deploy-targets.sh --git-range <base> <head>
  detect-deploy-targets.sh --dispatch --target auto|all|custom \
      [--api true|false] [--web true|false] [--coturn true|false] [--infra true|false] \
      [--files-from <path|->]

Writes GitHub Actions outputs when GITHUB_OUTPUT is set; otherwise prints key=value lines.
EOF
}

API=false
WEB=false
COTURN=false
INFRA=false
FULL=false
SKIP=false
REASON=""

bool() {
  case "${1:-}" in
    true|TRUE|1|yes|YES) echo true ;;
    *) echo false ;;
  esac
}

is_ignored() {
  local path="$1"
  case "$path" in
    docs/*|android/*|http/*|web/tools/*) return 0 ;;
    README.md|docs|android|http|.gitignore|.gitattributes) return 0 ;;
    docker-compose.yml|.env.example|build.ps1) return 0 ;;
    .github/workflows/ci.yml|.github/workflows/android-apk.yml) return 0 ;;
    *.md) return 0 ;;
  esac
  return 1
}

is_infra() {
  local path="$1"
  case "$path" in
    compose.prod.yaml|.env.production.example) return 0 ;;
    .github/workflows/deploy-vps.yml) return 0 ;;
    .github/scripts/*) return 0 ;;
  esac
  return 1
}

is_api() {
  local path="$1"
  case "$path" in
    src/*|pom.xml|Dockerfile|.dockerignore) return 0 ;;
    mvnw|mvnw.cmd|.mvn/*) return 0 ;;
  esac
  return 1
}

is_web() {
  local path="$1"
  case "$path" in
    web/*) return 0 ;;
  esac
  return 1
}

classify_files() {
  local path
  local saw_file=false
  local unknown=false
  local api=false web=false infra=false

  while IFS= read -r path || [ -n "$path" ]; do
    path="${path%$'\r'}"
    [ -z "$path" ] && continue
    saw_file=true

    if is_infra "$path"; then
      infra=true
      continue
    fi
    if is_api "$path"; then
      api=true
      continue
    fi
    if is_web "$path"; then
      web=true
      continue
    fi
    if is_ignored "$path"; then
      continue
    fi
    unknown=true
    echo "Unclassified path '$path'; falling back to a full deploy." >&2
  done

  if [ "$infra" = true ] || [ "$unknown" = true ]; then
    API=true
    WEB=true
    COTURN=true
    INFRA=true
    FULL=true
    SKIP=false
    if [ "$unknown" = true ]; then
      REASON="shared or unclassified paths changed; full deploy"
    else
      REASON="compose, workflow, or infra paths changed; full deploy"
    fi
    return
  fi

  API=$api
  WEB=$web
  COTURN=false
  INFRA=false
  FULL=false

  if [ "$API" = false ] && [ "$WEB" = false ]; then
    SKIP=true
    if [ "$saw_file" = true ]; then
      REASON="only non-deployable paths changed"
    else
      REASON="no changed paths detected"
    fi
  else
    SKIP=false
    REASON="deploying changed components"
  fi
}

read_files() {
  local src="$1"
  if [ "$src" = "-" ]; then
    cat
  else
    cat "$src"
  fi
}

git_changed_files() {
  local base="$1"
  local head="$2"
  if [ -z "$base" ] || [ "$base" = "0000000000000000000000000000000000000000" ]; then
    return 1
  fi
  if ! git cat-file -e "${base}^{commit}" 2>/dev/null; then
    return 1
  fi
  git diff --name-only "$base" "$head"
}

emit() {
  local dest="${GITHUB_OUTPUT:-}"
  {
    echo "api=$API"
    echo "web=$WEB"
    echo "coturn=$COTURN"
    echo "infra=$INFRA"
    echo "full=$FULL"
    echo "skip=$SKIP"
    echo "reason=$REASON"
  } | if [ -n "$dest" ]; then tee -a "$dest"; else cat; fi

  echo "Deploy plan: api=$API web=$WEB coturn=$COTURN infra=$INFRA full=$FULL skip=$SKIP ($REASON)" >&2
}

set_all() {
  API=true
  WEB=true
  COTURN=true
  INFRA=true
  FULL=true
  SKIP=false
  REASON="$1"
}

MODE=""
FILES_FROM=""
GIT_BASE=""
GIT_HEAD=""
DISPATCH_TARGET=""
DISPATCH_API=false
DISPATCH_WEB=false
DISPATCH_COTURN=false
DISPATCH_INFRA=false

while [ $# -gt 0 ]; do
  case "$1" in
    -h|--help) usage; exit 0 ;;
    --files-from) FILES_FROM="${2:-}"; shift 2 ;;
    --git-range) GIT_BASE="${2:-}"; GIT_HEAD="${3:-}"; shift 3 ;;
    --dispatch) MODE="dispatch"; shift ;;
    --target) DISPATCH_TARGET="${2:-}"; shift 2 ;;
    --api) DISPATCH_API="$(bool "${2:-}")"; shift 2 ;;
    --web) DISPATCH_WEB="$(bool "${2:-}")"; shift 2 ;;
    --coturn) DISPATCH_COTURN="$(bool "${2:-}")"; shift 2 ;;
    --infra) DISPATCH_INFRA="$(bool "${2:-}")"; shift 2 ;;
    *) echo "Unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
done

if [ "$MODE" = "dispatch" ]; then
  case "$DISPATCH_TARGET" in
    all)
      set_all "manual full deploy"
      ;;
    custom)
      API=$DISPATCH_API
      WEB=$DISPATCH_WEB
      COTURN=$DISPATCH_COTURN
      INFRA=$DISPATCH_INFRA
      if [ "$INFRA" = true ]; then
        # Infra updates Compose for the whole stack; keep image rebuilds optional.
        FULL=false
      fi
      if [ "$API" = false ] && [ "$WEB" = false ] && [ "$COTURN" = false ] && [ "$INFRA" = false ]; then
        echo "Custom deploy selected but no components were enabled." >&2
        exit 1
      fi
      SKIP=false
      REASON="manual custom deploy"
      ;;
    auto|"")
      if [ -n "$FILES_FROM" ]; then
        classify_files < <(read_files "$FILES_FROM")
      elif [ -n "$GIT_BASE" ] && [ -n "$GIT_HEAD" ]; then
        if changed="$(git_changed_files "$GIT_BASE" "$GIT_HEAD")"; then
          classify_files <<<"$changed"
        else
          set_all "could not diff dispatch base; full deploy"
        fi
      else
        if changed="$(git_changed_files "HEAD~1" "HEAD")"; then
          classify_files <<<"$changed"
        else
          set_all "could not diff HEAD~1; full deploy"
        fi
      fi
      if [ "$SKIP" = true ]; then
        REASON="manual auto: $REASON"
      else
        REASON="manual auto: $REASON"
      fi
      ;;
    *)
      echo "Unknown dispatch target: $DISPATCH_TARGET" >&2
      exit 1
      ;;
  esac
elif [ -n "$FILES_FROM" ]; then
  classify_files < <(read_files "$FILES_FROM")
elif [ -n "$GIT_BASE" ] && [ -n "$GIT_HEAD" ]; then
  if changed="$(git_changed_files "$GIT_BASE" "$GIT_HEAD")"; then
    classify_files <<<"$changed"
  else
    set_all "could not diff git range; full deploy"
  fi
else
  echo "Provide --files-from, --git-range, or --dispatch." >&2
  usage >&2
  exit 2
fi

emit
