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
          ? 'border-[#2882f2] bg-[#e8f2ff] ring-2 ring-[#2882f2]/25'
          : 'border-[#d2e3f8] bg-[#f1f7ff]'
      }`}
    >
      <div className="mb-1.5 flex items-start justify-between gap-2">
        <div className="font-medium text-stone-900">
          {index !== undefined && (
            <span className="mr-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded bg-[#2882f2] px-1 text-[10px] font-semibold text-white">
              {index}
            </span>
          )}
          {cleanQuestionTitle(source.questionTitle)}
        </div>
        <span className="shrink-0 rounded-full border border-[#cce0fb] bg-white px-2 py-0.5 text-[11px] text-[#1f76e6] tabular-nums">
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
          className="font-medium text-[#1f76e6] hover:underline"
        >
          去知乎看原回答 →
        </a>
      </div>
    </div>
  );
}
