import { NextResponse } from 'next/server';
import { callLlmJson, sanitizeInlineCitations } from '@/llm/client';
import { fallbackMemoir } from '@/llm/fallback';
import { buildMemoirPrompt } from '@/llm/prompts';
import { memoirRequestSchema, memoirSchema } from '@/llm/schemas';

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
  const maxIndex = payload.sources.length;
  const validIndices = new Set(payload.sources.map((s) => s.index));

  const llmResult = await callLlmJson({
    messages: buildMemoirPrompt(payload),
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
        : fallbackMemoir(payload).parallelNote,
    };
    return NextResponse.json({ memoir: sanitized, source: 'llm' });
  }

  return NextResponse.json({
    memoir: fallbackMemoir(payload),
    source: 'fallback',
  });
}
