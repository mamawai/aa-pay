import type { Room, User } from '@aa-pay/shared'

// 房间内存表：服务端是数据真相源，所有变更先改这里再广播
class RoomStore {
  private rooms = new Map<string, Room>()

  // 拿房间，不存在就创建（简化分享体验：拿到 roomId 即可加入）
  ensureRoom(roomId: string, name?: string): Room {
    let room = this.rooms.get(roomId)
    if (!room) {
      const now = Date.now()
      room = {
        id: roomId,
        name: name ?? `房间 ${roomId.slice(0, 4)}`,
        users: [],
        expenses: [],
        createdAt: now,
        updatedAt: now,
      }
      this.rooms.set(roomId, room)
    }
    return room
  }

  getRoom(roomId: string): Room | undefined {
    return this.rooms.get(roomId)
  }

  hasRoom(roomId: string): boolean {
    return this.rooms.has(roomId)
  }

  // 用于 M6 持久化遍历
  allRooms(): Room[] {
    return Array.from(this.rooms.values())
  }

  // 用于 M6 闲置卸载
  removeRoom(roomId: string): void {
    this.rooms.delete(roomId)
  }

  // 用于 M6 启动恢复时把磁盘房间灌入内存
  loadRoom(room: Room): void {
    // 重启后所有人默认 offline，等连进来再标 online
    room.users.forEach((u) => (u.online = false))
    this.rooms.set(room.id, room)
  }

  renameRoom(roomId: string, name: string): Room | undefined {
    const room = this.rooms.get(roomId)
    if (!room) return undefined
    room.name = name
    room.updatedAt = Date.now()
    return room
  }

  // 加入用户：同 userId 视为重连（更新 online 与 name），否则新建
  upsertUser(
    roomId: string,
    user: { id: string; name: string },
  ): { user: User; isNew: boolean } | undefined {
    const room = this.rooms.get(roomId)
    if (!room) return undefined
    const existing = room.users.find((u) => u.id === user.id)
    if (existing) {
      existing.name = user.name
      existing.online = true
      room.updatedAt = Date.now()
      return { user: existing, isNew: false }
    }
    const newUser: User = {
      id: user.id,
      name: user.name,
      online: true,
      joinedAt: Date.now(),
    }
    room.users.push(newUser)
    room.updatedAt = Date.now()
    return { user: newUser, isNew: true }
  }

  updateUser(
    roomId: string,
    userId: string,
    patch: Partial<Pick<User, 'name' | 'online'>>,
  ): User | undefined {
    const room = this.rooms.get(roomId)
    if (!room) return undefined
    const user = room.users.find((u) => u.id === userId)
    if (!user) return undefined
    if (patch.name !== undefined) user.name = patch.name
    if (patch.online !== undefined) user.online = patch.online
    room.updatedAt = Date.now()
    return user
  }
}

export const roomStore = new RoomStore()
