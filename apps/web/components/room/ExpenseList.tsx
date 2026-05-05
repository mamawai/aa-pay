'use client'

import { useRef, useState } from 'react'
import type { Expense, User } from '@aa-pay/shared'
import { absoluteImageUrl, uploadImage } from '@/lib/upload'

interface Props {
  expenses: Expense[]
  users: User[]
  currentUserId: string
  onToggleJoin: (id: string) => void
  onDelete: (id: string) => void
  // 创建者换/移除图片；imageUrl 传新 url；空串 = 移除
  onUpdateImage: (id: string, imageUrl: string) => void
}

const yuan = (cents: number) => `¥${(cents / 100).toFixed(2)}`

export function ExpenseList({
  expenses,
  users,
  currentUserId,
  onToggleJoin,
  onDelete,
  onUpdateImage,
}: Props) {
  const userMap = new Map(users.map((u) => [u.id, u]))
  // 点击缩略图 → 大图预览；null 表示关闭
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  return (
    <section className="space-y-2.5">
      <h2 className="text-sm font-semibold text-zinc-700">
        费用项{' '}
        <span className="text-zinc-400 font-normal">({expenses.length})</span>
      </h2>
      {expenses.length === 0 ? (
        <p className="text-sm text-zinc-400 py-6 text-center bg-white rounded-lg border border-dashed border-zinc-200">
          点右下角 ＋ 添加第一笔费用
        </p>
      ) : (
        <ul className="space-y-2">
          {expenses.map((e) => {
            const payer = userMap.get(e.payerId)
            const meIn = e.participantIds.includes(currentUserId)
            // 仅创建者可删 / 改图；旧数据迁移后 creatorId 兜底为 payerId
            const canEdit = e.creatorId === currentUserId
            const imgAbs = absoluteImageUrl(e.imageUrl)
            return (
              <li
                key={e.id}
                className="bg-white border border-zinc-200 rounded-xl p-3.5 space-y-2.5"
              >
                <div className="flex items-baseline justify-between">
                  <span className="font-medium text-zinc-900">{e.title}</span>
                  <span className="text-lg font-semibold text-zinc-900 tabular-nums">
                    {yuan(e.amountCents)}
                  </span>
                </div>
                <div className="text-xs text-zinc-500">
                  <span className="text-zinc-700 font-medium">
                    {payer?.name ?? '?'}
                  </span>
                  <span className="mx-1">付款</span>
                  <span className="mx-1 text-zinc-300">·</span>
                  <span>{e.participantIds.length} 人分摊</span>
                </div>
                {imgAbs && (
                  <button
                    type="button"
                    onClick={() => setPreviewUrl(imgAbs)}
                    className="block w-full rounded-lg overflow-hidden bg-zinc-50 border border-zinc-100 hover:opacity-90 transition"
                    aria-label="查看大图"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imgAbs}
                      alt="凭证"
                      className="w-full max-h-48 object-contain"
                    />
                  </button>
                )}
                <div className="flex flex-wrap gap-1">
                  {e.participantIds.map((pid) => (
                    <span
                      key={pid}
                      className={`text-xs px-2 py-0.5 rounded ${
                        pid === currentUserId
                          ? 'bg-zinc-900 text-white'
                          : 'bg-zinc-100 text-zinc-600'
                      }`}
                    >
                      {userMap.get(pid)?.name ?? pid.slice(0, 4)}
                    </span>
                  ))}
                </div>
                <div className="flex gap-2 pt-1.5 border-t border-zinc-100">
                  <button
                    type="button"
                    onClick={() => onToggleJoin(e.id)}
                    className={`flex-1 h-8 rounded-md text-xs font-medium transition ${
                      meIn
                        ? 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                        : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                    }`}
                  >
                    {meIn ? '取消参与' : '✋ 我也参与'}
                  </button>
                  {canEdit && (
                    <ImageEditButton
                      hasImage={!!imgAbs}
                      onChange={(url) => onUpdateImage(e.id, url)}
                    />
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => onDelete(e.id)}
                      className="h-8 px-3 rounded-md text-xs font-medium text-red-600 hover:bg-red-50 transition"
                    >
                      删除
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {previewUrl && (
        <div
          onClick={() => setPreviewUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 cursor-zoom-out"
          role="dialog"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt="凭证大图"
            className="max-w-full max-h-full object-contain"
          />
        </div>
      )}
    </section>
  )
}

// 创建者换图/移图小按钮：无图 → 上传；有图 → 移除 & 另选
function ImageEditButton({
  hasImage,
  onChange,
}: {
  hasImage: boolean
  onChange: (url: string) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  const pickAndUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    const res = await uploadImage(file)
    setBusy(false)
    if (!res.ok) {
      window.alert(res.error ?? '上传失败')
      return
    }
    onChange(res.url ?? '')
  }

  const removeImage = () => {
    if (!window.confirm('移除这张凭证图？')) return
    onChange('')
  }

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        className="h-8 px-3 rounded-md text-xs font-medium text-zinc-600 hover:bg-zinc-100 transition disabled:opacity-50"
        title={hasImage ? '换图' : '加图'}
      >
        {busy ? '上传中' : hasImage ? '换图' : '加图'}
      </button>
      {hasImage && (
        <button
          type="button"
          onClick={removeImage}
          className="h-8 px-2 rounded-md text-xs font-medium text-zinc-500 hover:bg-zinc-100 transition"
          title="移除图片"
        >
          ✕图
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={pickAndUpload}
        className="hidden"
      />
    </>
  )
}
