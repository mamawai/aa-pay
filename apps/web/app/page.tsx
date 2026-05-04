'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import {
  generateRoomId,
  getOrCreateUserId,
  getRememberedName,
  rememberName,
} from '@/lib/identity'

export default function HomePage() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [roomId, setRoomId] = useState('')
  const [mode, setMode] = useState<'create' | 'join'>('create')

  useEffect(() => {
    // 触发 userId 生成（localStorage 持久化身份）
    getOrCreateUserId()
    setName(getRememberedName())
  }, [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) return
    rememberName(trimmedName)
    const target =
      mode === 'create' ? generateRoomId() : roomId.trim().toLowerCase()
    if (!target) return
    router.push(`/r/${target}?name=${encodeURIComponent(trimmedName)}`)
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-zinc-50 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8 space-y-6">
        <header className="text-center space-y-1.5">
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900">
            aa-pay
          </h1>
          <p className="text-sm text-zinc-500">实时协作的费用分摊小工具</p>
        </header>

        <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 rounded-lg">
          <button
            type="button"
            onClick={() => setMode('create')}
            className={`py-2 rounded-md text-sm font-medium transition ${
              mode === 'create'
                ? 'bg-white shadow text-zinc-900'
                : 'text-zinc-500 hover:text-zinc-700'
            }`}
          >
            创建房间
          </button>
          <button
            type="button"
            onClick={() => setMode('join')}
            className={`py-2 rounded-md text-sm font-medium transition ${
              mode === 'join'
                ? 'bg-white shadow text-zinc-900'
                : 'text-zinc-500 hover:text-zinc-700'
            }`}
          >
            加入房间
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-zinc-700">
              你的名字
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="比如 小马"
              maxLength={30}
              className="w-full h-10 px-3 rounded-lg border border-zinc-200 focus:border-zinc-900 focus:outline-none transition"
              required
            />
          </div>

          {mode === 'join' && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-zinc-700">
                房间号
              </label>
              <input
                type="text"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                placeholder="6 位字符，如 a1b2c3"
                maxLength={20}
                className="w-full h-10 px-3 rounded-lg border border-zinc-200 focus:border-zinc-900 focus:outline-none transition font-mono"
                required
              />
            </div>
          )}

          <button
            type="submit"
            className="w-full h-10 rounded-lg bg-zinc-900 text-white text-sm font-medium hover:bg-zinc-800 transition"
          >
            {mode === 'create' ? '创建并进入' : '进入房间'}
          </button>
        </form>

        <p className="text-xs text-zinc-400 text-center">
          {mode === 'create'
            ? '创建后会得到一个房间号，分享给朋友即可'
            : '请向房间创建者要房间号'}
        </p>
      </div>
    </main>
  )
}
