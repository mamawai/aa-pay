import type { Server, Socket } from 'socket.io'
import type { ClientToServerEvents, ServerToClientEvents } from '@aa-pay/shared'
import { roomStore } from '../store/roomStore'
import { sessionStore } from '../store/sessionStore'
import { computeSettlement } from '../lib/state'

type Sock = Socket<ClientToServerEvents, ServerToClientEvents>
type Io = Server<ClientToServerEvents, ServerToClientEvents>

const MAX_TITLE = 60
// 上限：1 千万分（10 万元），避免离谱输入
const MAX_AMOUNT_CENTS = 100_000_00

// 校验 user id 是否在房间内（防止伪造 payerId/participantIds）
function userExists(roomId: string, userId: string): boolean {
  const room = roomStore.getRoom(roomId)
  return !!room?.users.some((u) => u.id === userId)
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
    const participantIds = Array.isArray(payload?.participantIds)
      ? [...new Set(payload.participantIds)]
      : []

    if (!title) return ack({ ok: false, error: '标题不能为空' })
    if (!Number.isInteger(amountCents) || amountCents <= 0 || amountCents > MAX_AMOUNT_CENTS) {
      return ack({ ok: false, error: '金额非法' })
    }
    if (!payerId || !userExists(session.roomId, payerId)) {
      return ack({ ok: false, error: '付款人不存在' })
    }
    if (participantIds.length === 0) {
      return ack({ ok: false, error: '参与者不能为空' })
    }
    for (const pid of participantIds) {
      if (!userExists(session.roomId, pid)) {
        return ack({ ok: false, error: `参与者 ${pid} 不存在` })
      }
    }

    const expense = roomStore.addExpense(session.roomId, {
      title,
      amountCents,
      payerId,
      participantIds,
    })
    if (!expense) return ack({ ok: false, error: '房间不存在' })

    ack({ ok: true, data: { id: expense.id } })
    io.to(session.roomId).emit('expense:changed', expense)
    io.to(session.roomId).emit('settlement:update', computeSettlement(session.roomId))
  })

  socket.on('expense:update', (payload) => {
    const session = sessionStore.get(socket.id)
    if (!session || !payload?.id) return

    const patch: {
      title?: string
      amountCents?: number
      payerId?: string
      participantIds?: string[]
    } = {}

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
    if (payload.payerId !== undefined) {
      if (!userExists(session.roomId, payload.payerId)) return
      patch.payerId = payload.payerId
    }
    if (payload.participantIds !== undefined) {
      if (!Array.isArray(payload.participantIds) || payload.participantIds.length === 0) return
      const dedup = [...new Set(payload.participantIds)]
      for (const pid of dedup) {
        if (!userExists(session.roomId, pid)) return
      }
      patch.participantIds = dedup
    }

    const expense = roomStore.updateExpense(session.roomId, payload.id, patch)
    if (!expense) return
    io.to(session.roomId).emit('expense:changed', expense)
    io.to(session.roomId).emit('settlement:update', computeSettlement(session.roomId))
  })

  socket.on('expense:delete', (payload) => {
    const session = sessionStore.get(socket.id)
    if (!session || !payload?.id) return
    const ok = roomStore.deleteExpense(session.roomId, payload.id)
    if (!ok) return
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
}
