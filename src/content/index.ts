import stagesRaw from '@content/stages.json';
import originsRaw from '@content/origins.json';
import tracksRaw from '@content/tracks.json';
import topicsRaw from '@content/topics.json';
import flavorRaw from '@content/flavor.json';
import actionsRaw from '@content/actions.json';
import badgesRaw from '@content/badges.json';
import studyCommonEventsRaw from '@content/events/common/study.json';
import earlyCommonEventsRaw from '@content/events/common/early_career.json';
import thirtiesCommonEventsRaw from '@content/events/common/thirties.json';
import midlifeCommonEventsRaw from '@content/events/common/midlife.json';
import lateCommonEventsRaw from '@content/events/common/late.json';
import consequenceCommonEventsRaw from '@content/events/common/consequences.json';
import bigtechEventsRaw from '@content/events/tracks/bigtech.json';
import civilServiceEventsRaw from '@content/events/tracks/civil_service.json';
import regularCorpEventsRaw from '@content/events/tracks/regular_corp.json';
import smallTownEventsRaw from '@content/events/tracks/small_town.json';
import freelanceEventsRaw from '@content/events/tracks/freelance.json';
import gradSchoolEventsRaw from '@content/events/tracks/grad_school.json';
import overseasEventsRaw from '@content/events/tracks/overseas.json';
import academiaEventsRaw from '@content/events/tracks/academia.json';
import { z } from 'zod';
import type { Condition, GameContent } from '@/engine/types';
import {
  flavorSchema,
  lifeActionSchema,
  lifeBadgeSchema,
  lifeEventSchema,
  originConfigSchema,
  stageSchema,
  topicSchema,
  trackSchema,
} from './schema';

let cachedContent: GameContent | null = null;

function assertValidConditionTracks(
  condition: Condition | undefined,
  trackIds: Set<string>,
  context: string,
): void {
  if (!condition?.tracks) return;
  for (const trackId of condition.tracks) {
    if (!trackIds.has(trackId)) {
      throw new Error(`${context} references unknown track: ${trackId}`);
    }
  }
}

export function loadContent(): GameContent {
  if (cachedContent) return cachedContent;

  const stages = z.array(stageSchema).parse(stagesRaw);
  const origins = originConfigSchema.parse(originsRaw);
  const tracks = z.array(trackSchema).parse(tracksRaw);
  const topics = z.array(topicSchema).parse(topicsRaw);
  const flavors = z.array(flavorSchema).parse(flavorRaw);
  const actions = z.array(lifeActionSchema).parse(actionsRaw);
  const badges = z.array(lifeBadgeSchema).parse(badgesRaw);

  const commonEvents = z
    .array(lifeEventSchema)
    .parse([
      ...studyCommonEventsRaw,
      ...earlyCommonEventsRaw,
      ...thirtiesCommonEventsRaw,
      ...midlifeCommonEventsRaw,
      ...lateCommonEventsRaw,
      ...consequenceCommonEventsRaw,
    ]);

  const trackPacks: Array<[string, unknown]> = [
    ['bigtech', bigtechEventsRaw],
    ['civil_service', civilServiceEventsRaw],
    ['regular_corp', regularCorpEventsRaw],
    ['small_town', smallTownEventsRaw],
    ['freelance', freelanceEventsRaw],
    ['grad_school', gradSchoolEventsRaw],
    ['overseas', overseasEventsRaw],
    ['academia', academiaEventsRaw],
  ];

  const trackEvents = trackPacks.flatMap(([trackId, raw]) => {
    const parsed = z.array(lifeEventSchema).parse(raw);
    for (const event of parsed) {
      if (!event.when.tracks?.includes(trackId)) {
        throw new Error(
          `Track event ${event.id} in tracks/${trackId}.json must include "${trackId}" in when.tracks`,
        );
      }
    }
    return parsed;
  });

  const events = [...commonEvents, ...trackEvents];

  // Referential integrity checks
  const trackIds = new Set(tracks.map((t) => t.id));
  const topicIds = new Set(topics.map((t) => t.id));
  const seenSourceIds = new Set<string>();
  const seenActionIds = new Set<string>();
  const seenEventIds = new Set<string>();

  if (!trackIds.has(origins.initialTrack)) {
    throw new Error(`Invalid initialTrack: ${origins.initialTrack}`);
  }

  for (const action of actions) {
    if (seenActionIds.has(action.id)) {
      throw new Error(`Duplicate LifeAction id: ${action.id}`);
    }
    seenActionIds.add(action.id);
    assertValidConditionTracks(action.visibleWhen, trackIds, `Action ${action.id}`);
    assertValidConditionTracks(action.requires, trackIds, `Action ${action.id}`);
  }

  for (const topic of topics) {
    for (const src of topic.sources) {
      if (seenSourceIds.has(src.id)) {
        throw new Error(`Duplicate SourceRef id across topics: ${src.id}`);
      }
      seenSourceIds.add(src.id);
    }
  }

  for (const event of events) {
    if (seenEventIds.has(event.id)) {
      throw new Error(`Duplicate LifeEvent id: ${event.id}`);
    }
    seenEventIds.add(event.id);

    if (!topicIds.has(event.topicId)) {
      throw new Error(`Event ${event.id} references unknown topicId: ${event.topicId}`);
    }
    assertValidConditionTracks(event.when, trackIds, `Event ${event.id}`);

    const seenChoiceIds = new Set<string>();
    for (const choice of event.choices) {
      if (seenChoiceIds.has(choice.id)) {
        throw new Error(`Duplicate Choice id ${choice.id} in event ${event.id}`);
      }
      seenChoiceIds.add(choice.id);
      assertValidConditionTracks(
        choice.visibleWhen,
        trackIds,
        `Event ${event.id} choice ${choice.id} visibleWhen`,
      );
      assertValidConditionTracks(
        choice.requires,
        trackIds,
        `Event ${event.id} choice ${choice.id} requires`,
      );
      for (const outcome of choice.outcomes) {
        assertValidConditionTracks(
          outcome.when,
          trackIds,
          `Event ${event.id} choice ${choice.id} outcome`,
        );
        if (outcome.setTrack && !trackIds.has(outcome.setTrack)) {
          throw new Error(
            `Event ${event.id} choice ${choice.id} sets unknown track: ${outcome.setTrack}`,
          );
        }
      }
    }
  }

  cachedContent = {
    stages,
    origins,
    tracks,
    topics,
    events,
    flavors,
    actions,
    badges,
  } as GameContent;

  return cachedContent;
}
