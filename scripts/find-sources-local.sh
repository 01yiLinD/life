#!/usr/bin/env bash
# Small, bounded editorial search: one page of five candidates per topic.
# Any failure (including 30001) stops the entire run. No retries or pagination.
set -euo pipefail
cd "$(dirname "$0")/.."
draft_dir="$(mktemp -d /tmp/life-sources.XXXXXX)"
printf '候选目录：%s\n' "$draft_dir"
# The first major_choice query was already reviewed; use its second query once.
node --import tsx scripts/find-sources.ts major_choice 1 > "$draft_dir/major_choice.json"
for topic in campus_love kaoyan_or_job stay_or_return overtime_health quit_or_hop buy_house marriage_child side_hustle midlife_layoff parent_illness health_alarm parent_farewell empty_nest retire_or_return; do
  printf '检索议题：%s\n' "$topic"
  node --import tsx scripts/find-sources.ts "$topic" > "$draft_dir/$topic.json"
done
printf '检索完成，请将这个目录路径告诉助手：%s\n' "$draft_dir"
