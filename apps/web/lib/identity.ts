import { customAlphabet, nanoid } from 'nanoid'

// roomId 用 32 个易读字符（去掉 i/l/o/u 这种容易混淆的），6 位 ≈ 10 亿种组合
const roomIdGen = customAlphabet('0123456789abcdefghjkmnpqrstvwxyz', 6)

const KEY_USER_ID = 'aa-pay:userId'
const KEY_USER_NAME = 'aa-pay:userName'

export function getOrCreateUserId(): string {
  if (typeof window === 'undefined') return ''
  const existing = window.localStorage.getItem(KEY_USER_ID)
  if (existing) return existing
  const fresh = nanoid(12)
  window.localStorage.setItem(KEY_USER_ID, fresh)
  return fresh
}

export function getRememberedName(): string {
  if (typeof window === 'undefined') return ''
  return window.localStorage.getItem(KEY_USER_NAME) ?? ''
}

export function rememberName(name: string): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(KEY_USER_NAME, name)
}

export function generateRoomId(): string {
  return roomIdGen()
}
