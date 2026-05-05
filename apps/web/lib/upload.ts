import { getSocket } from './socket'

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

// WS 基址：凭证图走 HTTP 相同 origin，前端拼绝对地址用
const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:4000'

// 图片走 HTTP(S)，WS_URL 可能配成 ws:/wss: 协议，这里统一转成 http:/https:
const HTTP_BASE = WS_URL.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:')

// 把后端返回的相对 url (/uploads/...) 拼成可展示的绝对 URL
export function absoluteImageUrl(relative: string | undefined): string | undefined {
  if (!relative) return undefined
  if (/^https?:\/\//.test(relative)) return relative
  return `${HTTP_BASE}${relative}`
}

export interface UploadResult {
  ok: boolean
  url?: string
  error?: string
}

// 前端选文件 → ArrayBuffer → socket 二进制上传
export async function uploadImage(file: File): Promise<UploadResult> {
  if (!ALLOWED_MIME.has(file.type)) {
    return { ok: false, error: '仅支持 jpg/png/webp/gif' }
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { ok: false, error: '图片不能超过 10MB' }
  }
  const data = await file.arrayBuffer()
  const socket = getSocket()
  return new Promise((resolve) => {
    // 防止后端不 ack 时前端永远挂起
    const timer = setTimeout(
      () => resolve({ ok: false, error: '上传超时' }),
      30_000,
    )
    socket.emit('image:upload', { data, mime: file.type, ext: '' }, (res) => {
      clearTimeout(timer)
      if (res.ok) resolve({ ok: true, url: res.data.url })
      else resolve({ ok: false, error: res.error })
    })
  })
}

// 通知服务端删除一张已上传但未引用的图（用于创建流程取消/换图回收孤儿）
export function deleteOrphanImage(relativeUrl: string | undefined): void {
  if (!relativeUrl) return
  getSocket().emit('image:delete', { url: relativeUrl })
}
