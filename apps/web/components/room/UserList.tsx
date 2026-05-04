import type { User } from '@aa-pay/shared'

interface Props {
  users: User[]
  currentUserId: string
}

export function UserList({ users, currentUserId }: Props) {
  const onlineCount = users.filter((u) => u.online).length
  return (
    <section className="space-y-2.5">
      <h2 className="text-sm font-semibold text-zinc-700">
        成员 <span className="text-zinc-400 font-normal">({onlineCount} 在线 / {users.length})</span>
      </h2>
      <div className="flex flex-wrap gap-2">
        {users.map((u) => (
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
            {u.id === currentUserId && (
              <span className="text-xs text-zinc-400">(你)</span>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
