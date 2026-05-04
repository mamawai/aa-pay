'use client'

import { useState } from 'react'
import type { ConnectionStatus } from '@/hooks/useRoom'

interface Props {
  roomId: string
  roomName: string
  userName: string
  status: ConnectionStatus
  onRenameRoom: (name: string) => void
  onRenameUser: (name: string) => void
}

export function RoomHeader({
  roomId,
  roomName,
  userName,
  status,
  onRenameRoom,
  onRenameUser,
}: Props) {
  return (
    <header className="bg-white rounded-xl shadow-sm p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <EditableText
            value={roomName}
            onSave={onRenameRoom}
            maxLength={50}
            displayClassName="text-xl font-bold text-zinc-900 truncate hover:bg-zinc-50 rounded px-1.5 -mx-1.5 py-0.5 transition cursor-text"
            inputClassName="text-xl font-bold text-zinc-900 bg-zinc-50 border border-zinc-300 rounded px-1.5 py-0.5 w-full outline-none focus:border-zinc-900"
          />
          <p className="text-xs text-zinc-400 font-mono mt-1">{roomId}</p>
        </div>
        <ConnectionBadge status={status} />
      </div>

      <div className="flex items-center gap-2 text-sm border-t border-zinc-100 pt-3">
        <span className="text-zinc-500 shrink-0">你：</span>
        <EditableText
          value={userName}
          onSave={onRenameUser}
          maxLength={30}
          displayClassName="font-medium text-zinc-900 hover:bg-zinc-50 rounded px-2 py-0.5 transition cursor-text"
          inputClassName="font-medium text-zinc-900 bg-zinc-50 border border-zinc-300 rounded px-2 py-0.5 outline-none focus:border-zinc-900 text-sm"
          suffix=" ✎"
        />
      </div>
    </header>
  )
}

// 点击切到 input，回车/失焦保存，Esc 取消
function EditableText({
  value,
  onSave,
  maxLength,
  displayClassName,
  inputClassName,
  suffix = '',
}: {
  value: string
  onSave: (v: string) => void
  maxLength: number
  displayClassName: string
  inputClassName: string
  suffix?: string
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)

  if (editing) {
    const commit = () => {
      const next = draft.trim()
      if (next && next !== value) onSave(next)
      setEditing(false)
    }
    return (
      <input
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
          if (e.key === 'Escape') {
            setDraft(value)
            setEditing(false)
          }
        }}
        maxLength={maxLength}
        className={inputClassName}
      />
    )
  }
  return (
    <button
      type="button"
      onClick={() => {
        setDraft(value)
        setEditing(true)
      }}
      className={displayClassName}
    >
      {value}
      {suffix}
    </button>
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
  return (
    <span className={`text-xs px-2.5 py-1 rounded-full ${cls} shrink-0`}>
      {text}
    </span>
  )
}
