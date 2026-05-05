import type { User } from '@aa-pay/shared'

interface Props {
  users: User[]
  currentUserId: string
  ownerId: string
  // 当前用户是否是房主；是则非自己用户旁显示 × 踢人按钮
  canRemove: boolean
  onRemove: (userId: string) => void
}

export function UserList({ users, currentUserId, ownerId, canRemove, onRemove }: Props) {
  const onlineCount = users.filter((u) => u.online).length
  return (
    <section className="space-y-2.5">
      <h2 className="text-sm font-semibold text-zinc-700">
        成员 <span className="text-zinc-400 font-normal">({onlineCount} 在线 / {users.length})</span>
      </h2>
      <div className="flex flex-wrap gap-2">
        {users.map((u) => {
          const isOwnerRow = u.id === ownerId
          const isSelf = u.id === currentUserId
          // 房主不能踢自己，也不能被踢
          const showKick = canRemove && !isSelf
          return (
            <div
              key={u.id}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm transition ${
                u.online
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-zinc-200 bg-zinc-50 text-zinc-400'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${u.online ? 'bg-emerald-500' : 'bg-zinc-300'}`}
              />
              <span className="font-medium">{u.name}</span>
              {isOwnerRow && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 font-medium">
                  房主
                </span>
              )}
              {isSelf && (
                <span className="text-xs text-zinc-400">(你)</span>
              )}
              {showKick && (
                <button
                  type="button"
                  onClick={() => onRemove(u.id)}
                  className="ml-0.5 w-4 h-4 rounded-full text-zinc-400 hover:text-red-600 hover:bg-red-50 transition flex items-center justify-center text-xs leading-none"
                  aria-label={`移除 ${u.name}`}
                  title="移除成员"
                >
                  ×
                </button>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
