import { promises as fs } from 'node:fs'
import path from 'node:path'
import { nanoid } from 'nanoid'

// 凭证图片落盘根目录；和 rooms 的 json 一级并列
const UPLOAD_ROOT = path.resolve(process.env.DATA_DIR ?? './data', 'uploads')

// 仅接受常见位图，避免 svg 这种可执行 xss
const ALLOWED_MIME = new Map<string, string>([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['image/gif', 'gif'],
])

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024 // 10MB

// 防路径遍历：roomId 必须 url-safe，文件名固定由 nanoid 生成
const VALID_ROOM_ID = /^[a-zA-Z0-9_-]+$/
const VALID_FILE = /^[a-zA-Z0-9_-]+\.(jpg|png|webp|gif)$/

export function isAllowedMime(mime: string): boolean {
  return ALLOWED_MIME.has(mime)
}

export function extOfMime(mime: string): string | undefined {
  return ALLOWED_MIME.get(mime)
}

// 写入图片，返回对外 URL（/uploads/<roomId>/<file>）
export async function saveImage(
  roomId: string,
  mime: string,
  data: Buffer,
): Promise<string> {
  if (!VALID_ROOM_ID.test(roomId)) throw new Error(`invalid roomId: ${roomId}`)
  const ext = extOfMime(mime)
  if (!ext) throw new Error(`unsupported mime: ${mime}`)
  if (data.byteLength > MAX_IMAGE_BYTES) throw new Error('image too large')

  const dir = path.join(UPLOAD_ROOT, roomId)
  await fs.mkdir(dir, { recursive: true })
  const name = `${nanoid(12)}.${ext}`
  await fs.writeFile(path.join(dir, name), data)
  return `/uploads/${roomId}/${name}`
}

// 删除单张图；忽略找不到的情况（重试/幂等友好）
export async function deleteImageByUrl(url: string | undefined): Promise<void> {
  if (!url) return
  const m = url.match(/^\/uploads\/([^/]+)\/([^/]+)$/)
  if (!m) return
  const [, roomId, file] = m
  if (!VALID_ROOM_ID.test(roomId!) || !VALID_FILE.test(file!)) return
  const full = path.join(UPLOAD_ROOT, roomId!, file!)
  await fs.rm(full, { force: true })
}

// HTTP 静态路由用：把 URL path 解析成绝对路径，阻止目录穿越
export function resolveUploadPath(urlPath: string): string | undefined {
  const m = urlPath.match(/^\/uploads\/([^/]+)\/([^/]+)$/)
  if (!m) return undefined
  const [, roomId, file] = m
  if (!VALID_ROOM_ID.test(roomId!) || !VALID_FILE.test(file!)) return undefined
  return path.join(UPLOAD_ROOT, roomId!, file!)
}

export function mimeOfExt(file: string): string {
  const ext = file.split('.').pop()?.toLowerCase()
  switch (ext) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg'
    case 'png':
      return 'image/png'
    case 'webp':
      return 'image/webp'
    case 'gif':
      return 'image/gif'
    default:
      return 'application/octet-stream'
  }
}
