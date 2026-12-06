import { NextResponse } from 'next/server';
import {
  buildContextSearchQuery,
  rankSourcesForContext,
} from '@/engine/sources';
import { callLlmJson, sanitizeInlineCitations } from '@/llm/client';
import { fallbackMemoir } from '@/llm/fallback';
import { buildMemoirPrompt } from '@/llm/prompts';
import { memoirRequestSchema, memoirSchema } from '@/llm/schemas';
import { searchZhihuByQuery } from '@/zhihu/search';

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = memoirRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request payload' },
      { status: 400 },
    );
  }

  const payload = parsed.data;
  let enrichedSources = [...payload.sources];

  // When Zhihu API credentials are configured, fetch live choice-matched answers for pivotal decisions
  if (process.env.ZHIHU_ACCESS_SECRET && payload.decisions.length > 0) {
    const pivotalDecisions = payload.decisions.slice(-3);
    const liveBatches = await Promise.all(
      pivotalDecisions.map(async (dec) => {
        const query = buildContextSearchQuery({
          eventTitle: dec.title,
          choiceLabel: dec.choice,
          trackName: payload.trackName,
        });
        const results = await searchZhihuByQuery(query, 2400);
        const ranked = rankSourcesForContext(results, {
          eventTitle: dec.title,
          choiceLabel: dec.choice,
          outcomeLog: dec.outcome,
          trackName: payload.trackName,
        });
        return { dec, top: ranked[0] };
      }),
    );

    const seenIds = new Set<string>();
    const merged: typeof enrichedSources = [];
    for (const item of liveBatches) {
      if (!item.top || seenIds.has(item.top.id)) continue;
      seenIds.add(item.top.id);
      merged.push({
        index: merged.length + 1,
        topicId: item.dec.topicId,
        matchedEventId: item.dec.eventId,
        source: item.top,
      });
    }
    for (const existing of payload.sources) {
      if (merged.length >= 10) break;
      if (seenIds.has(existing.source.id)) continue;
      seenIds.add(existing.source.id);
      merged.push({
        ...existing,
        index: merged.length + 1,
      });
    }
    if (merged.length > 0) {
      enrichedSources = merged;
    }
  }

  const enrichedPayload = {
    ...payload,
    sources: enrichedSources,
  };

  const maxIndex = enrichedSources.length;
  const validIndices = new Set(enrichedSources.map((s) => s.index));

  const llmResult = await callLlmJson({
    messages: buildMemoirPrompt(enrichedPayload),
    schema: memoirSchema,
    timeoutMs: 13000,
  });

  if (llmResult) {
    // Strip any out-of-range citation indices server-side in both cite[] and prose [n]
    const sanitized = {
      ...llmResult,
      chapters: llmResult.chapters.map((ch) => ({
        ...ch,
        text: sanitizeInlineCitations(ch.text, maxIndex),
        cite: ch.cite?.filter((n) => validIndices.has(n)),
      })),
      parallelNote: llmResult.parallelNote
        ? {
            text: sanitizeInlineCitations(llmResult.parallelNote.text, maxIndex),
            cite: llmResult.parallelNote.cite?.filter((n) => validIndices.has(n)),
          }
        : fallbackMemoir(enrichedPayload).parallelNote,
    };
    return NextResponse.json({
      memoir: sanitized,
      sources: enrichedSources,
      source: 'llm',
    });
  }

  return NextResponse.json({
    memoir: fallbackMemoir(enrichedPayload),
    sources: enrichedSources,
    source: 'fallback',
  });
}
