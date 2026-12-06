import type { ZodSchema } from 'zod';

interface ChatMessage {
  role: 'system' | 'user';
  content: string;
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function resolveLlmConfig() {
  const baseUrl = process.env.LLM_BASE_URL?.trim().replace(/\/+$/, '') ?? '';
  const model = process.env.LLM_MODEL?.trim() ?? '';
  const isZhihuZhida = baseUrl.includes('developer.zhihu.com');
  const apiKey =
    process.env.LLM_API_KEY?.trim() ||
    (isZhihuZhida ? process.env.ZHIHU_ACCESS_SECRET?.trim() ?? '' : '');

  if (!baseUrl || !apiKey || !model) {
    return null;
  }

  return { baseUrl, apiKey, model, isZhihuZhida };
}

export function isLlmConfigured(): boolean {
  return resolveLlmConfig() !== null;
}

/**
 * Calls an OpenAI-compatible JSON endpoint (or Zhihu Zhida /v1/chat/completions)
 * with timeout, zod validation, and 1 retry.
 * Returns null when unconfigured or on failure so callers cleanly use fallback templates.
 */
export async function callLlmJson<T>(params: {
  messages: ChatMessage[];
  schema: ZodSchema<T>;
  timeoutMs?: number;
  allowPlainTextWrap?: (raw: string) => T;
}): Promise<T | null> {
  const cfg = resolveLlmConfig();
  if (!cfg) return null;

  const timeoutMs = params.timeoutMs ?? (cfg.isZhihuZhida ? 15000 : 10000);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      };
      if (cfg.isZhihuZhida) {
        headers['X-Request-Timestamp'] = String(Math.floor(Date.now() / 1000));
      }

      // Zhihu Zhida only guarantees model / messages / stream fields
      const bodyPayload = cfg.isZhihuZhida
        ? {
            model: cfg.model,
            messages: params.messages,
            stream: false,
          }
        : {
            model: cfg.model,
            temperature: 0.65,
            response_format: { type: 'json_object' },
            messages: params.messages,
          };

      const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify(bodyPayload),
        signal: controller.signal,
      });

      if (!res.ok) {
        continue;
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawContent = data.choices?.[0]?.message?.content;
      if (!rawContent) continue;

      try {
        const parsed = JSON.parse(extractJsonText(rawContent));
        const validated = params.schema.safeParse(parsed);
        if (validated.success) {
          return validated.data;
        }
      } catch {
        // Zhida or some gateways may ignore JSON instructions and return plain prose.
        if (params.allowPlainTextWrap) {
          const cleaned = rawContent
            .replace(/```[\s\S]*?```/g, '')
            .replace(/\s+/g, ' ')
            .trim();
          if (cleaned.length >= 6) {
            const wrapped = params.allowPlainTextWrap(cleaned);
            const validated = params.schema.safeParse(wrapped);
            if (validated.success) {
              return validated.data;
            }
          }
        }
      }
    } catch {
      // Never log secrets or raw errors containing headers; retry once then fallback.
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}

/**
 * Removes out-of-range [n] citations from LLM text.
 */
export function sanitizeInlineCitations(text: string, maxIndex: number): string {
  return text.replace(/\[(\d+)\]/g, (match, numStr: string) => {
    const n = Number.parseInt(numStr, 10);
    if (Number.isNaN(n) || n < 1 || n > maxIndex) {
      return '';
    }
    return match;
  });
}
