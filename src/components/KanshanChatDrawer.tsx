'use client';

import { useState } from 'react';
import {
  formatOriginSummary,
  getKanshanMoodForState,
  getWealthTierLabel,
} from '@/engine';
import type {
  ChatMemoryEntry,
  GameContent,
  KanshanMood,
  LifeState,
} from '@/engine';
import { KanshanAvatar } from './KanshanAvatar';

interface KanshanChatDrawerProps {
  state: LifeState;
  content: GameContent;
  remainingChats: number;
  onChatSaved: (entry: ChatMemoryEntry) => void;
  onClose: () => void;
}

interface ChatTurn {
  role: 'user' | 'kanshan';
  text: string;
  age?: number;
  mood?: KanshanMood;
  source?: 'llm' | 'fallback';
}

const QUICK_PROMPTS = [
  '我刚才的选择是不是太冒险了？',
  '帮我看看现在的状态，该怎么调重心？',
  '有点累，陪我随便聊两句',
];

export function KanshanChatDrawer({
  state,
  content,
  remainingChats,
  onChatSaved,
  onClose,
}: KanshanChatDrawerProps) {
  const stageDef = content.stages.find((s) => s.id === state.stage);
  const trackDef = content.tracks.find((t) => t.id === state.track);
  const baseMood = getKanshanMoodForState(state);

  // Hydrate conversation from persisted state.chats so Kanshan never forgets!
  const persistedTurns: ChatTurn[] = (state.chats ?? []).flatMap((c) => [
    { role: 'user' as const, text: c.userText, age: c.age },
    {
      role: 'kanshan' as const,
      text: c.kanshanReply,
      age: c.age,
      mood: c.mood ?? 'warm',
    },
  ]);

  const [turns, setTurns] = useState<ChatTurn[]>([
    ...persistedTurns,
    {
      role: 'kanshan',
      text:
        persistedTurns.length > 0
          ? `又在 ${state.age} 岁停下来了。这会儿在「${trackDef?.name ?? '路上'}」感觉怎么样，接着上次的聊？`
          : `时间先帮你按住暂停。${state.age} 岁这会儿在「${trackDef?.name ?? '路上'}」，想吐槽还是想一起算算账？`,
      mood: baseMood,
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim().slice(0, 60);
    if (!trimmed || sending || remainingChats <= 0) return;

    setSending(true);
    setInput('');

    const historyForApi = turns
      .slice(-6)
      .map((t) => ({ role: t.role, text: t.text.slice(0, 240) }));

    setTurns((prev) => [...prev, { role: 'user', text: trimmed, age: state.age }]);

    const statSummary = [
      `健康 ${state.stats.health}`,
      `物质 ${getWealthTierLabel(state.stats.wealth, content)}`,
      `能力 ${state.stats.ability}`,
      `心态 ${state.stats.mood}`,
      `羁绊 ${state.stats.bonds}`,
    ].join('，');

    const recentLogs = state.log.slice(-4).map((l) => `${l.age}岁：${l.text}`);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          age: state.age,
          stageName: stageDef?.name ?? state.stage,
          trackName: trackDef?.name ?? state.track,
          originSummary: formatOriginSummary(state, content),
          statSummary,
          recentLogs,
          userMessage: trimmed,
          mode: 'free_chat',
          history: historyForApi,
        }),
      });
      if (!res.ok) throw new Error('Chat failed');
      const data = (await res.json()) as {
        reply: string;
        mood: KanshanMood;
        source: 'llm' | 'fallback';
      };

      onChatSaved({
        age: state.age,
        stage: state.stage,
        userText: trimmed,
        kanshanReply: data.reply,
        mood: data.mood,
      });

      setTurns((prev) => [
        ...prev,
        {
          role: 'kanshan',
          text: data.reply,
          age: state.age,
          mood: data.mood,
          source: data.source,
        },
      ]);
    } catch {
      const fallbackText =
        '信号有点飘，不过这句话我记下了。先喘口气，按你此刻最踏实的节奏往下走就好。';
      onChatSaved({
        age: state.age,
        stage: state.stage,
        userText: trimmed,
        kanshanReply: fallbackText,
        mood: 'warm',
      });
      setTurns((prev) => [
        ...prev,
        {
          role: 'kanshan',
          text: fallbackText,
          age: state.age,
          mood: 'warm',
          source: 'fallback',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-[#4f729c]/32 p-4 backdrop-blur-[2px] sm:items-center">
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border border-[#d6e8fd] bg-[#f8fbff] p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between border-b border-[#e2effd] pb-3">
          <div className="flex items-center gap-3">
            <KanshanAvatar
              mood={turns[turns.length - 1]?.mood ?? baseMood}
              size="sm"
              thinkingPulse={sending}
            />
            <div>
              <div className="text-sm font-semibold text-stone-900">
                和刘看山聊两句
              </div>
              <div className="text-[11px] text-stone-500">
                {state.age} 岁 · {stageDef?.name} · 聊过的话会被看山记进人生手记（本阶段剩{' '}
                {remainingChats} 次）
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-stone-200 bg-white px-3 py-1 text-xs text-stone-600 hover:border-stone-400 hover:text-stone-900"
          >
            继续人生
          </button>
        </div>

        <div className="mb-3 flex-1 space-y-2.5 overflow-y-auto pr-1">
          {turns.map((turn, idx) => (
            <div
              key={idx}
              className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm leading-6 ${
                  turn.role === 'user'
                    ? 'bg-[#2882f2] text-white'
                    : 'border border-[#d2e3f8] bg-white text-stone-800'
                }`}
              >
                {turn.age !== undefined && turn.role === 'user' && (
                  <div className="mb-0.5 text-[10px] text-white/80">
                    {turn.age} 岁时你说
                  </div>
                )}
                <p>{turn.text}</p>
              </div>
            </div>
          ))}
          {sending && (
            <div className="text-xs text-stone-400">刘看山正在想怎么回你…</div>
          )}
        </div>

        {remainingChats > 0 ? (
          <>
            <div className="mb-2.5 flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending}
                  onClick={() => void sendMessage(prompt)}
                  className="cursor-pointer rounded-full border border-[#c8defa] bg-white px-2.5 py-1 text-xs text-[#3c5c84] transition hover:border-[#2882f2] hover:text-[#1f76e6] disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                maxLength={60}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="说点什么（最多 60 字）…"
                disabled={sending}
                className="flex-1 rounded-xl border border-[#c5ddf9] bg-white px-3.5 py-2 text-sm text-stone-900 outline-none focus:border-[#2882f2]"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="cursor-pointer rounded-xl bg-[#2882f2] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#1b71df] disabled:opacity-50"
              >
                发送
              </button>
            </form>
          </>
        ) : (
          <div className="rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-center text-xs text-stone-500">
            这一阶段聊得差不多了，继续往前走吧，下一个阶段再接着聊。
          </div>
        )}
      </div>
    </div>
  );
}
