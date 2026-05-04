'use client'

import { useState, type FormEvent } from 'react'
import type { User } from '@aa-pay/shared'

interface Props {
  users: User[]
  currentUserId: string
  onSubmit: (data: {
    title: string
    amountCents: number
    payerId: string
    participantIds: string[]
  }) => Promise<{ ok: boolean; error?: string }>
  onClose: () => void
}

export function CreateExpenseDialog({
  users,
  currentUserId,
  onSubmit,
  onClose,
}: Props) {
  const [title, setTitle] = useState('')
  // UI 用元为单位输入；提交时 ×100 转成分
  const [amountStr, setAmountStr] = useState('')
  const [payerId, setPayerId] = useState(currentUserId)
  const [participantIds, setParticipantIds] = useState<string[]>(
    users.map((u) => u.id),
  )
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const toggleParticipant = (id: string) => {
    setParticipantIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    const trimmedTitle = title.trim()
    if (!trimmedTitle) return setError('请填写标题')

    const amountYuan = Number(amountStr)
    if (!Number.isFinite(amountYuan) || amountYuan <= 0) {
      return setError('金额必须是正数')
    }
    const amountCents = Math.round(amountYuan * 100)
    if (amountCents <= 0) return setError('金额过小')

    if (participantIds.length === 0) return setError('至少选 1 个参与者')

    setSubmitting(true)
    const res = await onSubmit({
      title: trimmedTitle,
      amountCents,
      payerId,
      participantIds,
    })
    setSubmitting(false)

    if (!res.ok) {
      setError(res.error ?? '创建失败')
      return
    }
    onClose()
  }

  const allSelected = participantIds.length === users.length

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40">
      <div className="w-full max-w-md bg-white rounded-t-2xl sm:rounded-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
        <header className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-zinc-900">添加费用</h3>
          <button
            onClick={onClose}
            type="button"
            className="text-zinc-400 hover:text-zinc-600 text-xl leading-none px-2"
            aria-label="关闭"
          >
            ✕
          </button>
        </header>

        <form onSubmit={submit} className="space-y-3.5">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-zinc-700">标题</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="如：住宿、午餐"
              maxLength={60}
              className="w-full h-10 px-3 rounded-lg border border-zinc-200 focus:border-zinc-900 focus:outline-none transition"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-zinc-700">
              金额（元）
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              placeholder="如：150.00"
              className="w-full h-10 px-3 rounded-lg border border-zinc-200 focus:border-zinc-900 focus:outline-none transition tabular-nums"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-zinc-700">付款人</label>
            <select
              value={payerId}
              onChange={(e) => setPayerId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-zinc-200 focus:border-zinc-900 focus:outline-none transition bg-white"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                  {u.id === currentUserId ? ' (你)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-zinc-700">
                参与分摊
              </label>
              <button
                type="button"
                onClick={() =>
                  setParticipantIds(allSelected ? [] : users.map((u) => u.id))
                }
                className="text-xs text-zinc-500 hover:text-zinc-900"
              >
                {allSelected ? '清空' : '全选'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {users.map((u) => {
                const checked = participantIds.includes(u.id)
                return (
                  <label
                    key={u.id}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer text-sm transition ${
                      checked
                        ? 'border-zinc-900 bg-zinc-50'
                        : 'border-zinc-200 hover:border-zinc-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleParticipant(u.id)}
                      className="accent-zinc-900"
                    />
                    <span className="truncate">
                      {u.name}
                      {u.id === currentUserId ? ' (你)' : ''}
                    </span>
                  </label>
                )
              })}
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 p-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-10 rounded-lg border border-zinc-200 text-sm font-medium text-zinc-700 hover:bg-zinc-50 transition"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 h-10 rounded-lg bg-zinc-900 text-white text-sm font-medium hover:bg-zinc-800 transition disabled:opacity-50"
            >
              {submitting ? '提交中...' : '保存'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
