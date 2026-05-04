import type { Server, Socket } from 'socket.io'
import type { ClientToServerEvents, ServerToClientEvents } from '@aa-pay/shared'
import { roomStore } from '../store/roomStore'
import { sessionStore } from '../store/sessionStore'

type Sock = Socket<ClientToServerEvents, ServerToClientEvents>
type Io = Server<ClientToServerEvents, ServerToClientEvents>

export function registerConnectionHandlers(io: Io, socket: Sock): void {
  socket.on('disconnect', (reason) => {
    console.log(`[ws] disconnected: ${socket.id} (${reason})`)

    const session = sessionStore.unbind(socket.id)
    if (!session) return

    const { roomId, userId } = session

    // 同一 user 还有其他 tab 在线 -> 不变 offline，避免误判
    if (sessionStore.hasOtherSocket(socket.id, userId, roomId)) {
      return
    }

    const user = roomStore.updateUser(roomId, userId, { online: false })
    if (!user) return
    io.to(roomId).emit('user:changed', user)
  })
}
