import { NextResponse } from 'next/server';
import { loadContent } from '@/content';
import { callLlmJson, sanitizeInlineCitations } from '@/llm/client';
import { fallbackAskText } from '@/llm/fallback';
import { buildAskPrompt } from '@/llm/prompts';
import { askLlmOutputSchema, askRequestSchema } from '@/llm/schemas';
import { searchTopicWithFallback } from '@/zhihu/search';

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = askRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request payload' },
      { status: 400 },
    );
  }

  const {
    topicId,
    hometownLabel,
    originSummary,
    age,
    eventTitle,
    choices,
    statSummary,
  } = parsed.data;
  const content = loadContent();
  const topic = content.topics.find((t) => t.id === topicId);
  if (!topic) {
    return NextResponse.json({ error: 'Topic not found' }, { status: 404 });
  }

  const { sources, tier } = await searchTopicWithFallback({
    topic,
    hometownLabel,
  });

  const llmResult = await callLlmJson({
    messages: buildAskPrompt({
      originSummary,
      age,
      eventTitle,
      topicName: topic.name,
      choices,
      statSummary,
      sources,
    }),
    schema: askLlmOutputSchema,
    timeoutMs: 15000,
    allowPlainTextWrap: (raw) => ({ text: raw.slice(0, 340) }),
  });

  const text = llmResult
    ? sanitizeInlineCitations(llmResult.text, sources.length)
    : fallbackAskText({
        topicName: topic.name,
        sources,
        hometownLabel,
        choices,
      });

  return NextResponse.json({
    text,
    sources,
    tier,
    usedLlm: Boolean(llmResult),
  });
}
