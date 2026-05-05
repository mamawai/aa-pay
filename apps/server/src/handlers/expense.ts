import type { Server, Socket } from 'socket.io'
import type { ClientToServerEvents, ServerToClientEvents } from '@aa-pay/shared'
import { roomStore } from '../store/roomStore'
import { sessionStore } from '../store/sessionStore'
import { computeSettlement } from '../lib/state'
import {
  MAX_IMAGE_BYTES,
  deleteImageByUrl,
  isAllowedMime,
  saveImage,
} from '../store/imageStore'

type Sock = Socket<ClientToServerEvents, ServerToClientEvents>
type Io = Server<ClientToServerEvents, ServerToClientEvents>

const MAX_TITLE = 60
// 上限：1 千万分（10 万元），避免离谱输入
const MAX_AMOUNT_CENTS = 100_000_00

// 校验 user id 是否在房间内（防止伪造 payerId）
function userExists(roomId: string, userId: string): boolean {
  const room = roomStore.getRoom(roomId)
  return !!room?.users.some((u) => u.id === userId)
}

// imageUrl 必须是合法形状（/uploads/<roomId>/<file>），避免前端塞外站 url 或路径穿越
const VALID_IMAGE_URL = /^\/uploads\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+\.(jpg|png|webp|gif)$/

// 进一步要求图片的 roomId 段必须等于当前会话房间，防止跨房间引用（进而触发跨房间删除）
function isImageUrlInRoom(url: string, roomId: string): boolean {
  if (!VALID_IMAGE_URL.test(url)) return false
  const seg = url.split('/')[2] // /uploads/<roomId>/<file> → 索引 2
  return seg === roomId
}

export function registerExpenseHandlers(io: Io, socket: Sock): void {
  socket.on('expense:create', (payload, ack) => {
    const session = sessionStore.get(socket.id)
    if (!session) {
      ack({ ok: false, error: '未加入房间' })
      return
    }

    const title = (payload?.title ?? '').trim().slice(0, MAX_TITLE)
    const amountCents = Number(payload?.amountCents)
    const payerId = (payload?.payerId ?? '').trim()
    // participantIds 允许为空数组：创建后由成员自己举手加入（需求4）
    const participantIds = Array.isArray(payload?.participantIds)
      ? [...new Set(payload.participantIds)]
      : []
    const imageUrl = typeof payload?.imageUrl === 'string' ? payload.imageUrl : ''

    if (!title) return ack({ ok: false, error: '标题不能为空' })
    if (!Number.isInteger(amountCents) || amountCents <= 0 || amountCents > MAX_AMOUNT_CENTS) {
      return ack({ ok: false, error: '金额非法' })
    }
    if (!payerId || !userExists(session.roomId, payerId)) {
      return ack({ ok: false, error: '付款人不存在' })
    }
    for (const pid of participantIds) {
      if (!userExists(session.roomId, pid)) {
        return ack({ ok: false, error: `参与者 ${pid} 不存在` })
      }
    }
    if (imageUrl && !isImageUrlInRoom(imageUrl, session.roomId)) {
      return ack({ ok: false, error: '图片地址非法' })
    }

    const expense = roomStore.addExpense(session.roomId, {
      title,
      amountCents,
      payerId,
      creatorId: session.userId,
      participantIds,
      imageUrl: imageUrl || undefined,
    })
    if (!expense) return ack({ ok: false, error: '房间不存在' })

    ack({ ok: true, data: { id: expense.id } })
    io.to(session.roomId).emit('expense:changed', expense)
    io.to(session.roomId).emit('settlement:update', computeSettlement(session.roomId))
  })

  socket.on('expense:update', (payload) => {
    const session = sessionStore.get(socket.id)
    if (!session || !payload?.id) return
    // 仅创建者能编辑（同删除规则）
    const room = roomStore.getRoom(session.roomId)
    const existing = room?.expenses.find((e) => e.id === payload.id)
    if (!existing || existing.creatorId !== session.userId) return

    const patch: { title?: string; amountCents?: number; imageUrl?: string } = {}

    if (payload.title !== undefined) {
      const t = payload.title.trim().slice(0, MAX_TITLE)
      if (!t) return
      patch.title = t
    }
    if (payload.amountCents !== undefined) {
      if (
        !Number.isInteger(payload.amountCents) ||
        payload.amountCents <= 0 ||
        payload.amountCents > MAX_AMOUNT_CENTS
      ) {
        return
      }
      patch.amountCents = payload.amountCents
    }
    if (payload.imageUrl !== undefined) {
      // 空串 = 移除；非空需合法形状且必须属于当前房间
      if (payload.imageUrl !== '' && !isImageUrlInRoom(payload.imageUrl, session.roomId)) return
      patch.imageUrl = payload.imageUrl
    }

    // 记录旧 url，用于替换/移除时清理文件
    const oldImageUrl = existing.imageUrl
    const expense = roomStore.updateExpense(session.roomId, payload.id, patch)
    if (!expense) return

    if (patch.imageUrl !== undefined && oldImageUrl && oldImageUrl !== patch.imageUrl) {
      void deleteImageByUrl(oldImageUrl).catch((e) =>
        console.error('[image] delete on replace failed:', e),
      )
    }

    io.to(session.roomId).emit('expense:changed', expense)
    io.to(session.roomId).emit('settlement:update', computeSettlement(session.roomId))
  })

  socket.on('expense:delete', (payload) => {
    const session = sessionStore.get(socket.id)
    if (!session || !payload?.id) return
    // 只有创建者能删自己的费用：拒绝其他人误删/恶意删除
    const room = roomStore.getRoom(session.roomId)
    const exp = room?.expenses.find((e) => e.id === payload.id)
    if (!exp || exp.creatorId !== session.userId) return
    const imageUrl = exp.imageUrl
    const ok = roomStore.deleteExpense(session.roomId, payload.id)
    if (!ok) return
    if (imageUrl) {
      void deleteImageByUrl(imageUrl).catch((e) =>
        console.error('[image] delete on expense-delete failed:', e),
      )
    }
    io.to(session.roomId).emit('expense:deleted', { id: payload.id })
    io.to(session.roomId).emit('settlement:update', computeSettlement(session.roomId))
  })

  // 当前用户对某费用举手/取消举手
  socket.on('expense:toggle-join', (payload) => {
    const session = sessionStore.get(socket.id)
    if (!session || !payload?.id) return
    const expense = roomStore.toggleExpenseParticipant(
      session.roomId,
      payload.id,
      session.userId,
    )
    if (!expense) return
    io.to(session.roomId).emit('expense:changed', expense)
    io.to(session.roomId).emit('settlement:update', computeSettlement(session.roomId))
  })

  // 上传凭证图片：二进制塞进 ArrayBuffer，服务端落盘后回 URL
  socket.on('image:upload', async (payload, ack) => {
    const session = sessionStore.get(socket.id)
    if (!session) return ack({ ok: false, error: '未加入房间' })
    const mime = typeof payload?.mime === 'string' ? payload.mime : ''
    if (!isAllowedMime(mime)) return ack({ ok: false, error: '不支持的图片格式' })

    // 兼容 Buffer / ArrayBuffer / Uint8Array（socket.io 不同平台传过来类型不一）
    const raw = payload?.data as unknown
    let buf: Buffer
    if (Buffer.isBuffer(raw)) buf = raw
    else if (raw instanceof ArrayBuffer) buf = Buffer.from(raw)
    else if (raw instanceof Uint8Array) buf = Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength)
    else return ack({ ok: false, error: '图片数据非法' })

    if (buf.byteLength === 0) return ack({ ok: false, error: '图片为空' })
    if (buf.byteLength > MAX_IMAGE_BYTES) return ack({ ok: false, error: '图片超过 10MB' })

    try {
      const url = await saveImage(session.roomId, mime, buf)
      ack({ ok: true, data: { url } })
    } catch (e) {
      console.error('[image] save failed:', e)
      ack({ ok: false, error: '图片保存失败' })
    }
  })

  // 创建流程取消/换图时主动回收孤儿图片；仅允许删当前房间下的，避免被滥用为跨房间删除
  socket.on('image:delete', (payload) => {
    const session = sessionStore.get(socket.id)
    if (!session) return
    const url = typeof payload?.url === 'string' ? payload.url : ''
    if (!url || !isImageUrlInRoom(url, session.roomId)) return
    void deleteImageByUrl(url).catch((e) =>
      console.error('[image] orphan delete failed:', e),
    )
  })
}
