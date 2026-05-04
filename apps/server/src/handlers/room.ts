import type { Server, Socket } from 'socket.io'
import type { ClientToServerEvents, ServerToClientEvents } from '@aa-pay/shared'
import { roomStore } from '../store/roomStore'
import { sessionStore } from '../store/sessionStore'
import { computeRoomState } from '../lib/state'

type Sock = Socket<ClientToServerEvents, ServerToClientEvents>
type Io = Server<ClientToServerEvents, ServerToClientEvents>

// 用户名最长 30 字符，房间名最长 50；超过自动截断
const MAX_USER_NAME = 30
const MAX_ROOM_NAME = 50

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

    // 通知房间其他人：有人加入或重连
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
}
