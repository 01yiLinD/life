import type { SourceRef } from '@/engine/types';

interface SourceCardProps {
  source: SourceRef;
  index?: number;
  highlighted?: boolean;
}

function cleanQuestionTitle(title: string): string {
  return title.replace(/\s*-\s*知乎\s*$/, '').trim();
}

export function SourceCard({
  source,
  index,
  highlighted = false,
}: SourceCardProps) {
  return (
    <div
      className={`rounded-xl border p-3.5 text-sm transition-all duration-500 ${
        highlighted
          ? 'border-[#1772f6] bg-blue-50/80 ring-2 ring-[#1772f6]/25'
          : 'border-blue-100 bg-blue-50/40'
      }`}
    >
      <div className="mb-1.5 flex items-start justify-between gap-2">
        <div className="font-medium text-stone-900">
          {index !== undefined && (
            <span className="mr-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded bg-[#1772f6] px-1 text-[10px] font-semibold text-white">
              {index}
            </span>
          )}
          {cleanQuestionTitle(source.questionTitle)}
        </div>
        <span className="shrink-0 rounded-full border border-blue-100 bg-white px-2 py-0.5 text-[11px] text-[#1772f6] tabular-nums">
          {source.voteUpCount} 赞同
        </span>
      </div>

      <p className="mb-2.5 leading-relaxed text-stone-700">「{source.excerpt}」</p>

      <div className="flex items-center justify-between text-xs text-stone-500">
        <span>答主：{source.authorName}</span>
        <a
          href={source.url}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-[#1772f6] hover:underline"
        >
          去知乎看原回答 →
        </a>
      </div>
    </div>
  );
}
