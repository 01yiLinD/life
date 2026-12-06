import { NextResponse } from 'next/server';
import { callLlmJson } from '@/llm/client';
import { fallbackChatReply } from '@/llm/fallback';
import { buildChatPrompt } from '@/llm/prompts';
import { chatLlmOutputSchema, chatRequestSchema } from '@/llm/schemas';

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request payload' },
      { status: 400 },
    );
  }

  const payload = parsed.data;
  const llmResult = await callLlmJson({
    messages: buildChatPrompt(payload),
    schema: chatLlmOutputSchema,
    timeoutMs: 12000,
    allowPlainTextWrap: (raw) => ({
      reply: raw.slice(0, 220),
      mood: 'warm',
    }),
  });

  if (llmResult) {
    return NextResponse.json({
      reply: llmResult.reply,
      mood: llmResult.mood,
      source: 'llm',
    });
  }

  const fb = fallbackChatReply(payload);
  return NextResponse.json({
    reply: fb.reply,
    mood: fb.mood,
    source: 'fallback',
  });
}
