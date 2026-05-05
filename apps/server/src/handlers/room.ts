import type { Server, Socket } from 'socket.io'
import type { ClientToServerEvents, ServerToClientEvents } from '@aa-pay/shared'
import { roomStore } from '../store/roomStore'
import { sessionStore } from '../store/sessionStore'
import { computeRoomState, computeSettlement } from '../lib/state'
import { deleteImageByUrl } from '../store/imageStore'

type Sock = Socket<ClientToServerEvents, ServerToClientEvents>
type Io = Server<ClientToServerEvents, ServerToClientEvents>

// 用户名最长 30 字符，房间名最长 50；超过自动截断
const MAX_USER_NAME = 30
const MAX_ROOM_NAME = 50

// roomId 校验与 persistence 的落盘字符集一致，前置到 join 避免 ack 成功但无法落盘的不一致
const VALID_ROOM_ID = /^[a-zA-Z0-9_-]{1,32}$/

const trim = (s: string | undefined, max: number): string =>
  (s ?? '').trim().slice(0, max)

export function registerRoomHandlers(io: Io, socket: Sock): void {
  socket.on('room:join', (payload, ack) => {
    const roomId = (payload?.roomId ?? '').trim()
    const userId = (payload?.userId ?? '').trim()
    const userName = trim(payload?.userName, MAX_USER_NAME)
    if (!roomId || !userId || !userName) {
      ack({ ok: false, error: '参数缺失：roomId / userId / userName 都必填' })
      return
    }
    if (!VALID_ROOM_ID.test(roomId)) {
      ack({ ok: false, error: '房间号格式非法（仅字母数字 _-，最长 32 位）' })
      return
    }

    // 单例 socket 跨房间跳转场景：先把本 socket 从旧房间 leave 掉，避免继续收到旧房广播串状态。
    // 如果旧房 + 旧用户在本 socket 离开后没有其他连接了，则把他置为 offline 并广播
    const prev = sessionStore.get(socket.id)
    if (prev && (prev.roomId !== roomId || prev.userId !== userId)) {
      void socket.leave(prev.roomId)
      sessionStore.unbind(socket.id)
      if (!sessionStore.hasOtherSocket(socket.id, prev.userId, prev.roomId)) {
        const offlined = roomStore.updateUser(prev.roomId, prev.userId, { online: false })
        if (offlined) io.to(prev.roomId).emit('user:changed', offlined)
      }
    }

    const room = roomStore.ensureRoom(roomId)
    const result = roomStore.upsertUser(roomId, { id: userId, name: userName })
    if (!result) {
      ack({ ok: false, error: '房间状态异常' })
      return
    }

    sessionStore.bind(socket.id, { roomId, userId })
    void socket.join(roomId)

    // 给加入者推完整快照
    ack({ ok: true, data: computeRoomState(room) })

    // 通知房间其他人:有人加入或重连
    socket.to(roomId).emit('user:changed', result.user)
  })

  socket.on('room:rename', (payload) => {
    const session = sessionStore.get(socket.id)
    if (!session) return
    const name = trim(payload?.name, MAX_ROOM_NAME)
    if (!name) return
    const room = roomStore.renameRoom(session.roomId, name)
    if (!room) return
    io.to(session.roomId).emit('room:meta-changed', { name: room.name })
  })

  socket.on('user:rename', (payload) => {
    const session = sessionStore.get(socket.id)
    if (!session) return
    const name = trim(payload?.name, MAX_USER_NAME)
    if (!name) return
    const user = roomStore.updateUser(session.roomId, session.userId, { name })
    if (!user) return
    io.to(session.roomId).emit('user:changed', user)
  })

  // 房主踢人：校验请求者是 ownerId、目标不是自己；级联删该用户付的费用、清掉其他费用的 participantId
  socket.on('user:remove', (payload) => {
    const session = sessionStore.get(socket.id)
    if (!session) return
    const targetId = (payload?.userId ?? '').trim()
    if (!targetId) return

    const room = roomStore.getRoom(session.roomId)
    if (!room) return
    if (room.ownerId !== session.userId) return
    if (targetId === session.userId) return
    if (!room.users.some((u) => u.id === targetId)) return

    const result = roomStore.removeUserCascade(session.roomId, targetId)
    if (!result) return

    // 异步清理被删费用的图片文件（不阻塞广播）
    for (const url of result.deletedImageUrls) {
      void deleteImageByUrl(url).catch((e) =>
        console.error('[image] delete on cascade failed:', e),
      )
    }

    // 顺序：先发 expense 变化（前端按 id 处理），再发 user:removed（前端清用户列表 / 踢被删者），最后重算结算
    for (const id of result.deletedExpenseIds) {
      io.to(session.roomId).emit('expense:deleted', { id })
    }
    for (const exp of result.updatedExpenses) {
      io.to(session.roomId).emit('expense:changed', exp)
    }
    io.to(session.roomId).emit('user:removed', { userId: targetId })
    io.to(session.roomId).emit('settlement:update', computeSettlement(session.roomId))

    // 主动断开被踢者所有 socket（多 tab 一并踢），防止前端被绕过后继续操作
    for (const sid of sessionStore.socketIdsOf(session.roomId, targetId)) {
      io.sockets.sockets.get(sid)?.disconnect(true)
    }
  })
}
