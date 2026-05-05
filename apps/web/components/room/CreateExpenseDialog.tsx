'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { User } from '@aa-pay/shared'
import { absoluteImageUrl, deleteOrphanImage, uploadImage } from '@/lib/upload'

interface Props {
  users: User[]
  currentUserId: string
  onSubmit: (data: {
    title: string
    amountCents: number
    payerId: string
    participantIds: string[]
    imageUrl?: string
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
  // 创建者不自动参与；谁要分摊谁自己举手（需求4）
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // 图片：先本地预览，提交时随表单走；失败可重选
  const [imageUrl, setImageUrl] = useState<string>('') // 服务端返回的相对 url
  const [localPreview, setLocalPreview] = useState<string>('')
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  // 已成功提交（关闭时不再清孤儿图）；用 ref 避免 setState 异步导致 unmount 判断不准
  const committedRef = useRef(false)
  // 当前已上传但未提交的 url；同一引用便于 unmount 时取最新值
  const pendingImageRef = useRef<string>('')

  // Dialog 关闭时若还存在已上传未引用的图，通知服务端回收
  useEffect(() => {
    return () => {
      if (committedRef.current) return
      if (pendingImageRef.current) deleteOrphanImage(pendingImageRef.current)
    }
  }, [])

  const handlePickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // 允许相同文件再次选中
    if (!file) return
    setError(null)
    // 换图前先回收上一张孤儿
    if (pendingImageRef.current) {
      deleteOrphanImage(pendingImageRef.current)
      pendingImageRef.current = ''
    }
    setUploading(true)
    const preview = URL.createObjectURL(file)
    setLocalPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return preview
    })
    const res = await uploadImage(file)
    setUploading(false)
    if (!res.ok) {
      setError(res.error ?? '图片上传失败')
      setLocalPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev)
        return ''
      })
      return
    }
    pendingImageRef.current = res.url ?? ''
    setImageUrl(res.url ?? '')
  }

  const clearImage = () => {
    if (pendingImageRef.current) {
      deleteOrphanImage(pendingImageRef.current)
      pendingImageRef.current = ''
    }
    setImageUrl('')
    setLocalPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return ''
    })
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
    if (uploading) return setError('图片上传中，请稍候')

    setSubmitting(true)
    const res = await onSubmit({
      title: trimmedTitle,
      amountCents,
      payerId,
      participantIds: [],
      imageUrl: imageUrl || undefined,
    })
    setSubmitting(false)

    if (!res.ok) {
      setError(res.error ?? '创建失败')
      return
    }
    // 提交成功后图已被 expense 引用，unmount 不再回收
    committedRef.current = true
    onClose()
  }

  // 展示用图：本地预览优先，上传成功后切服务端 URL
  const displayImage = localPreview || absoluteImageUrl(imageUrl) || ''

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
            <label className="text-sm font-medium text-zinc-700">
              凭证图片 <span className="text-zinc-400 font-normal">（可选，≤10MB）</span>
            </label>
            {displayImage ? (
              <div className="relative rounded-lg border border-zinc-200 overflow-hidden bg-zinc-50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={displayImage} alt="凭证" className="w-full max-h-60 object-contain" />
                {uploading && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-white text-sm">
                    上传中...
                  </div>
                )}
                <button
                  type="button"
                  onClick={clearImage}
                  className="absolute top-2 right-2 h-7 w-7 rounded-full bg-black/60 text-white text-sm hover:bg-black/80 transition"
                  aria-label="移除图片"
                >
                  ✕
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full h-20 rounded-lg border border-dashed border-zinc-300 text-sm text-zinc-500 hover:border-zinc-400 hover:bg-zinc-50 transition"
              >
                点击选择图片
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handlePickFile}
              className="hidden"
            />
          </div>

          <p className="text-xs text-zinc-400">
            创建后默认无人参与分摊；谁要分摊点"✋ 我也参与"自行举手。
          </p>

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
              disabled={submitting || uploading}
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
