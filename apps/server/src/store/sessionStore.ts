// socket 与 (roomId, userId) 的双向绑定
// 一个用户可能开多个 tab（多个 socket 共享一个 userId），断一个 tab 不应让用户变 offline
interface Session {
  roomId: string
  userId: string
}

class SessionStore {
  private sessions = new Map<string, Session>()

  bind(socketId: string, session: Session): void {
    this.sessions.set(socketId, session)
  }

  get(socketId: string): Session | undefined {
    return this.sessions.get(socketId)
  }

  unbind(socketId: string): Session | undefined {
    const session = this.sessions.get(socketId)
    if (session) this.sessions.delete(socketId)
    return session
  }

  // 同一个 user 在同一个 room 是否还有其他活跃 socket（多 tab 场景）
  hasOtherSocket(socketId: string, userId: string, roomId: string): boolean {
    for (const [sid, s] of this.sessions) {
      if (sid !== socketId && s.userId === userId && s.roomId === roomId) {
        return true
      }
    }
    return false
  }

  // 房间还有任何在线 socket 吗（用于 M6 闲置卸载判断）
  hasAnySocket(roomId: string): boolean {
    for (const s of this.sessions.values()) {
      if (s.roomId === roomId) return true
    }
    return false
  }

  // 找某用户在某房间的全部 socketId（房主踢人时用来主动断开被踢者的连接）
  socketIdsOf(roomId: string, userId: string): string[] {
    const out: string[] = []
    for (const [sid, s] of this.sessions) {
      if (s.roomId === roomId && s.userId === userId) out.push(sid)
    }
    return out
  }
}

export const sessionStore = new SessionStore()
