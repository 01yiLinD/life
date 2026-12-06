import { formatWan } from '@/engine/finance';
import type { FinanceState } from '@/engine/types';

interface WealthLedgerCardProps {
  finance: FinanceState;
  compact?: boolean;
}

export function WealthLedgerCard({
  finance,
  compact = false,
}: WealthLedgerCardProps) {
  const cashNegative = finance.cashWan < 0;
  const cashTight = finance.cashWan >= 0 && finance.cashWan < 5;
  const netCashflowPositive = finance.lastNetCashflowWan >= 0;

  const rigidItems: Array<{ label: string; amount: number; alert?: boolean }> = [];
  if (finance.breakdown.mortgageWan > 0) {
    rigidItems.push({ label: '房贷', amount: finance.breakdown.mortgageWan });
  }
  if (finance.breakdown.childWan > 0) {
    rigidItems.push({ label: '育儿教育', amount: finance.breakdown.childWan });
  }
  if (finance.breakdown.medicalWan > 0) {
    rigidItems.push({ label: '医疗照护', amount: finance.breakdown.medicalWan, alert: true });
  }
  if (finance.breakdown.debtInterestWan > 0) {
    rigidItems.push({ label: '欠款利息', amount: finance.breakdown.debtInterestWan, alert: true });
  }

  if (compact) {
    return (
      <div
        className={`rounded-xl border px-3 py-2.5 text-xs transition ${
          cashNegative
            ? 'border-rose-300 bg-rose-50/70'
            : 'border-[#dceafa] bg-white/95'
        }`}
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] text-stone-500">
              <span>现金存款</span>
              {cashNegative && (
                <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-medium text-white">
                  现金流警报
                </span>
              )}
              {cashTight && !cashNegative && (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                  偏紧
                </span>
              )}
            </div>
            <div
              className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                cashNegative ? 'text-rose-700' : 'text-stone-900'
              }`}
            >
              {formatWan(finance.cashWan)}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-stone-500">
              净资产
              {finance.assetWan > 0 && (
                <span className="ml-1 text-[10px] text-stone-400">
                  (房产 {formatWan(finance.assetWan)})
                </span>
              )}
            </div>
            <div
              className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                finance.netWorthWan < 0 ? 'text-rose-700' : 'text-stone-900'
              }`}
            >
              {formatWan(finance.netWorthWan)}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-stone-500">本年收支</div>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5 font-mono text-xs tabular-nums">
              <span className="text-emerald-700">
                +{formatWan(finance.lastIncomeWan)}
              </span>
              <span className="text-stone-300">/</span>
              <span className="text-amber-800">
                -{formatWan(finance.lastExpenseWan)}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                  netCashflowPositive
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-rose-100 text-rose-700'
                }`}
              >
                结余 {formatWan(finance.lastNetCashflowWan, { signed: true })}
              </span>
            </div>
          </div>

          <div>
            <div className="text-[11px] text-stone-500">当前负债</div>
            <div
              className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                finance.debtWan > 0 ? 'text-amber-800' : 'text-stone-500'
              }`}
            >
              {finance.debtWan > 0 ? formatWan(finance.debtWan) : '无负债'}
            </div>
          </div>
        </div>

        {rigidItems.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-stone-200/70 pt-1.5 text-[11px] text-stone-500">
            <span className="text-stone-400">年度刚性账单：</span>
            {rigidItems.map((item) => (
              <span
                key={item.label}
                className={`rounded-full border px-2 py-0.5 tabular-nums ${
                  item.alert
                    ? 'border-rose-200 bg-rose-50 text-rose-700'
                    : 'border-amber-200/80 bg-amber-50/70 text-amber-900'
                }`}
              >
                {item.label} -{formatWan(item.amount)}/年
              </span>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#dceafa] bg-[#f7fbff] p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-semibold text-[#1e334d]">半生财富统计账单</span>
        <span className="text-[11px] text-stone-400">单位：万元</span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-[#e3effd] bg-white p-3">
          <div className="text-[11px] text-stone-500">终局净资产</div>
          <div
            className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
              finance.netWorthWan < 0 ? 'text-rose-700' : 'text-stone-950'
            }`}
          >
            {formatWan(finance.netWorthWan)}
          </div>
          <div className="mt-0.5 text-[11px] text-stone-400 tabular-nums">
            现金 {formatWan(finance.cashWan)}
            {finance.assetWan > 0 ? ` · 房产 ${formatWan(finance.assetWan)}` : ''}
          </div>
        </div>

        <div className="rounded-lg border border-[#e3effd] bg-white p-3">
          <div className="text-[11px] text-stone-500">生涯最高 / 现金低谷</div>
          <div className="mt-1 font-mono text-base font-semibold text-stone-900 tabular-nums">
            {formatWan(finance.peakNetWorthWan)}
          </div>
          <div
            className={`mt-0.5 text-[11px] tabular-nums ${
              finance.lowestCashWan < 0 ? 'text-rose-600' : 'text-stone-400'
            }`}
          >
            最低现金 {formatWan(finance.lowestCashWan)}
          </div>
        </div>

        <div className="rounded-lg border border-[#e3effd] bg-white p-3">
          <div className="text-[11px] text-stone-500">累计收入 / 支出</div>
          <div className="mt-1 font-mono text-sm font-semibold text-emerald-700 tabular-nums">
            +{formatWan(finance.totalEarnedWan)}
          </div>
          <div className="mt-0.5 font-mono text-xs text-amber-800 tabular-nums">
            -{formatWan(finance.totalSpentWan)}
          </div>
        </div>

        <div className="rounded-lg border border-[#e3effd] bg-white p-3">
          <div className="text-[11px] text-stone-500">终局剩余负债</div>
          <div
            className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
              finance.debtWan > 0 ? 'text-amber-800' : 'text-emerald-700'
            }`}
          >
            {finance.debtWan > 0 ? formatWan(finance.debtWan) : '已清零'}
          </div>
          <div className="mt-0.5 text-[11px] text-stone-400">
            {finance.debtWan > 0 ? '仍背负债务尾款' : '无债一身轻'}
          </div>
        </div>
      </div>
    </div>
  );
}
