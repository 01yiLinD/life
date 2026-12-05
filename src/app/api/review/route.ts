import { NextResponse } from 'next/server';
import { callLlmJson } from '@/llm/client';
import { fallbackStageReview } from '@/llm/fallback';
import { buildReviewPrompt } from '@/llm/prompts';
import { reviewRequestSchema, stageReviewSchema } from '@/llm/schemas';

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = reviewRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request payload' },
      { status: 400 },
    );
  }

  const payload = parsed.data;
  const llmResult = await callLlmJson({
    messages: buildReviewPrompt(payload),
    schema: stageReviewSchema,
    timeoutMs: 9500,
  });

  if (llmResult) {
    return NextResponse.json({ review: llmResult, source: 'llm' });
  }

  return NextResponse.json({
    review: fallbackStageReview(payload),
    source: 'fallback',
  });
}
