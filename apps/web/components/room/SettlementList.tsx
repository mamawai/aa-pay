import type { Transfer, User } from '@aa-pay/shared'

interface Props {
  settlement: Transfer[]
  users: User[]
}

const yuan = (cents: number) => `¥${(cents / 100).toFixed(2)}`

export function SettlementList({ settlement, users }: Props) {
  const userMap = new Map(users.map((u) => [u.id, u]))
  const total = settlement.reduce((s, t) => s + t.amountCents, 0)

  return (
    <section className="space-y-2.5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold text-zinc-700">最终转账（最短路径）</h2>
        {settlement.length > 0 && (
          <span className="text-xs text-zinc-400 tabular-nums">
            {settlement.length} 笔 · 共 {yuan(total)}
          </span>
        )}
      </div>
      {settlement.length === 0 ? (
        <p className="text-sm text-zinc-400 py-3 text-center bg-white rounded-lg border border-dashed border-zinc-200">
          大家两清，无需转账
        </p>
      ) : (
        <ul className="bg-white border border-zinc-200 rounded-xl divide-y divide-zinc-100 overflow-hidden">
          {settlement.map((t, i) => (
            <li
              key={`${t.fromUserId}-${t.toUserId}-${i}`}
              className="flex items-center justify-between px-3.5 py-2.5 text-sm"
            >
              <div className="flex items-center gap-2">
                <span className="font-medium text-zinc-900">
                  {userMap.get(t.fromUserId)?.name ?? t.fromUserId.slice(0, 4)}
                </span>
                <span className="text-zinc-300">→</span>
                <span className="font-medium text-zinc-900">
                  {userMap.get(t.toUserId)?.name ?? t.toUserId.slice(0, 4)}
                </span>
              </div>
              <span className="font-semibold tabular-nums text-emerald-700">
                {yuan(t.amountCents)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
