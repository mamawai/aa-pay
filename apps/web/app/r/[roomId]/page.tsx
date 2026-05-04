'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import {
  getOrCreateUserId,
  getRememberedName,
  rememberName,
} from '@/lib/identity'
import { useRoom, type ConnectionStatus } from '@/hooks/useRoom'
import { UserList } from '@/components/room/UserList'
import { ExpenseList } from '@/components/room/ExpenseList'
import { SettlementList } from '@/components/room/SettlementList'

export default function RoomPage() {
  const params = useParams<{ roomId: string }>()
  const searchParams = useSearchParams()
  const router = useRouter()

  const [userId, setUserId] = useState('')
  const [userName, setUserName] = useState('')

  useEffect(() => {
    const id = getOrCreateUserId()
    const queryName = searchParams.get('name')
    const remembered = getRememberedName()
    const name = (queryName ?? remembered).trim()
    if (!name) {
      router.replace('/')
      return
    }
    rememberName(name)
    setUserId(id)
    setUserName(name)
  }, [searchParams, router])

  if (!userId || !userName) {
    return (
      <main className="min-h-screen flex items-center justify-center text-zinc-500">
        准备中...
      </main>
    )
  }

  return <RoomView roomId={params.roomId} userId={userId} userName={userName} />
}

function RoomView({
  roomId,
  userId,
  userName,
}: {
  roomId: string
  userId: string
  userName: string
}) {
  const { state, status, error } = useRoom(roomId, userId, userName)

  return (
    <main className="min-h-screen bg-zinc-50">
      <div className="max-w-2xl mx-auto p-4 pb-24 space-y-5">
        <header className="flex items-center justify-between bg-white rounded-xl shadow-sm p-4">
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-zinc-900 truncate">
              {state?.name ?? '加载中...'}
            </h1>
            <p className="text-xs text-zinc-400 font-mono mt-0.5">{roomId}</p>
          </div>
          <ConnectionBadge status={status} />
        </header>

        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {state && (
          <>
            <UserList users={state.users} currentUserId={userId} />
            <ExpenseList expenses={state.expenses} users={state.users} />
            <SettlementList settlement={state.settlement} users={state.users} />
          </>
        )}
      </div>
    </main>
  )
}

function ConnectionBadge({ status }: { status: ConnectionStatus }) {
  const config: Record<ConnectionStatus, { text: string; cls: string }> = {
    connecting: { text: '连接中', cls: 'bg-amber-100 text-amber-800' },
    connected: { text: '已连接', cls: 'bg-emerald-100 text-emerald-800' },
    disconnected: { text: '已断开', cls: 'bg-zinc-100 text-zinc-600' },
    error: { text: '连接错误', cls: 'bg-red-100 text-red-800' },
  }
  const { text, cls } = config[status]
  return <span className={`text-xs px-2.5 py-1 rounded-full ${cls} shrink-0`}>{text}</span>
}
