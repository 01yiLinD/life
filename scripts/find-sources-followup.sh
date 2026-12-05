#!/usr/bin/env bash
# Only three outstanding topics, one additional query each. Stop on any error.
set -euo pipefail
cd "$(dirname "$0")/.."
draft_dir="$(mktemp -d /tmp/life-sources-followup.XXXXXX)"
printf '候选目录：%s\n' "$draft_dir"
for topic in side_hustle health_alarm empty_nest; do
  node --import tsx scripts/find-sources.ts "$topic" 1 > "$draft_dir/$topic.json"
done
printf '完成，请告知此目录：%s\n' "$draft_dir"
