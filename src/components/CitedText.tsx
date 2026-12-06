'use client';

import { Fragment } from 'react';

interface CitedTextProps {
  text: string;
  onSelectCite?: (index: number) => void;
}

export function CitedText({ text, onSelectCite }: CitedTextProps) {
  const parts = text.split(/(\[\d+\])/g);

  return (
    <>
      {parts.map((part, i) => {
        const match = part.match(/^\[(\d+)\]$/);
        if (!match) {
          return <Fragment key={i}>{part}</Fragment>;
        }
        const citeNum = Number.parseInt(match[1], 10);
        return (
          <button
            key={i}
            type="button"
            onClick={() => {
              if (onSelectCite) {
                onSelectCite(citeNum);
              } else {
                const el = document.getElementById(`zhihu-source-${citeNum}`);
                el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }
            }}
            title={`查看引用的第 ${citeNum} 条知乎真实回答`}
            className="mx-0.5 inline-flex h-4 min-w-4 -translate-y-0.5 cursor-pointer items-center justify-center rounded bg-[#2882f2] px-1 font-sans text-[10px] font-semibold text-white transition hover:bg-[#1b71df]"
          >
            {citeNum}
          </button>
        );
      })}
    </>
  );
}
