'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import {
  getOrCreateUserId,
  getRememberedName,
  rememberName,
} from '@/lib/identity'
import { useRoom } from '@/hooks/useRoom'
import { UserList } from '@/components/room/UserList'
import { ExpenseList } from '@/components/room/ExpenseList'
import { SettlementList } from '@/components/room/SettlementList'
import { RoomHeader } from '@/components/room/RoomHeader'
import { CreateExpenseDialog } from '@/components/room/CreateExpenseDialog'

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
  const { state, status, error, kicked, socket } = useRoom(roomId, userId, userName)
  const [creating, setCreating] = useState(false)
  const router = useRouter()

  // 被房主踢出时回首页（alert 让用户感知，避免一闪而过）
  useEffect(() => {
    if (!kicked) return
    window.alert('你已被房主移出房间')
    router.replace('/')
  }, [kicked, router])

  // me 来自服务端权威状态（包含最新 name），fallback 到 URL 上的 name
  const me = state?.users.find((u) => u.id === userId)
  const displayName = me?.name ?? userName
  const isOwner = state?.ownerId === userId

  const renameRoom = (name: string) => socket.emit('room:rename', { name })
  const renameUser = (name: string) => {
    socket.emit('user:rename', { name })
    rememberName(name)
  }
  const toggleJoin = (id: string) => socket.emit('expense:toggle-join', { id })
  const deleteExpense = (id: string) => {
    if (!window.confirm('删除这条费用？')) return
    socket.emit('expense:delete', { id })
  }
  const removeUser = (targetId: string) => {
    const target = state?.users.find((u) => u.id === targetId)
    const relatedCount =
      state?.expenses.filter(
        (e) =>
          e.payerId === targetId ||
          e.creatorId === targetId ||
          e.participantIds.includes(targetId),
      ).length ?? 0
    const msg =
      `移除 ${target?.name ?? targetId.slice(0, 4)}？\n` +
      (relatedCount > 0
        ? `将同步清理其相关的 ${relatedCount} 条费用（作为付款人或创建者的整条删除，参与者中移除）。`
        : '该成员暂无关联费用。')
    if (!window.confirm(msg)) return
    socket.emit('user:remove', { userId: targetId })
  }
  const createExpense = (data: {
    title: string
    amountCents: number
    payerId: string
    participantIds: string[]
    imageUrl?: string
  }): Promise<{ ok: boolean; error?: string }> =>
    new Promise((resolve) => {
      socket.emit('expense:create', data, (res) => {
        if (res.ok) resolve({ ok: true })
        else resolve({ ok: false, error: res.error })
      })
    })
  const updateImage = (id: string, imageUrl: string) =>
    socket.emit('expense:update', { id, imageUrl })

  return (
    <main className="min-h-screen bg-zinc-50">
      <div className="max-w-2xl mx-auto p-4 pb-24 space-y-5">
        <RoomHeader
          roomId={roomId}
          roomName={state?.name ?? '加载中...'}
          userName={displayName}
          status={status}
          onRenameRoom={renameRoom}
          onRenameUser={renameUser}
        />

        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {state && (
          <>
            <UserList
              users={state.users}
              currentUserId={userId}
              ownerId={state.ownerId}
              canRemove={isOwner}
              onRemove={removeUser}
            />
            <ExpenseList
              expenses={state.expenses}
              users={state.users}
              currentUserId={userId}
              onToggleJoin={toggleJoin}
              onDelete={deleteExpense}
              onUpdateImage={updateImage}
            />
            <SettlementList settlement={state.settlement} users={state.users} />
          </>
        )}
      </div>

      {state && (
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="fixed bottom-6 right-6 sm:right-[max(1.5rem,calc(50%-19rem))] h-14 w-14 rounded-full bg-zinc-900 text-white shadow-lg hover:bg-zinc-800 transition flex items-center justify-center text-2xl font-light"
          aria-label="添加费用"
        >
          ＋
        </button>
      )}

      {creating && state && (
        <CreateExpenseDialog
          users={state.users}
          currentUserId={userId}
          onSubmit={createExpense}
          onClose={() => setCreating(false)}
        />
      )}
    </main>
  )
}
