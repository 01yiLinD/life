import stagesRaw from '@content/stages.json';
import originsRaw from '@content/origins.json';
import tracksRaw from '@content/tracks.json';
import topicsRaw from '@content/topics.json';
import flavorRaw from '@content/flavor.json';
import actionsRaw from '@content/actions.json';
import badgesRaw from '@content/badges.json';
import studyEventsRaw from '@content/events/study.json';
import earlyEventsRaw from '@content/events/early_career.json';
import thirtiesEventsRaw from '@content/events/thirties.json';
import midlifeEventsRaw from '@content/events/midlife.json';
import lateEventsRaw from '@content/events/late.json';
import { z } from 'zod';
import type { GameContent } from '@/engine/types';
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

export function loadContent(): GameContent {
  if (cachedContent) return cachedContent;

  const stages = z.array(stageSchema).parse(stagesRaw);
  const origins = originConfigSchema.parse(originsRaw);
  const tracks = z.array(trackSchema).parse(tracksRaw);
  const topics = z.array(topicSchema).parse(topicsRaw);
  const flavors = z.array(flavorSchema).parse(flavorRaw);
  const actions = z.array(lifeActionSchema).parse(actionsRaw);
  const badges = z.array(lifeBadgeSchema).parse(badgesRaw);
  const events = z
    .array(lifeEventSchema)
    .parse([
      ...studyEventsRaw,
      ...earlyEventsRaw,
      ...thirtiesEventsRaw,
      ...midlifeEventsRaw,
      ...lateEventsRaw,
    ]);

  // Referential integrity checks
  const trackIds = new Set(tracks.map((t) => t.id));
  const topicIds = new Set(topics.map((t) => t.id));
  const seenSourceIds = new Set<string>();
  const seenActionIds = new Set<string>();

  if (!trackIds.has(origins.initialTrack)) {
    throw new Error(`Invalid initialTrack: ${origins.initialTrack}`);
  }

  for (const action of actions) {
    if (seenActionIds.has(action.id)) {
      throw new Error(`Duplicate LifeAction id: ${action.id}`);
    }
    seenActionIds.add(action.id);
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
    if (!topicIds.has(event.topicId)) {
      throw new Error(`Event ${event.id} references unknown topicId: ${event.topicId}`);
    }
    for (const choice of event.choices) {
      for (const outcome of choice.outcomes) {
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
