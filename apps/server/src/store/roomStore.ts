import type { Expense, Room, User } from '@aa-pay/shared'
import { nanoid } from 'nanoid'
import { loadRoomFromDisk, persistRoomDebounced } from './persistence'

// 房间内存表：服务端是数据真相源，所有变更先改这里再广播
// 任何写操作完成后通过 notifyChange 触发 1s debounce 落盘（M6）
class RoomStore {
  private rooms = new Map<string, Room>()

  private notifyChange(roomId: string): void {
    const room = this.rooms.get(roomId)
    if (room) persistRoomDebounced(room)
  }

  // 拿房间，不存在就创建（简化分享体验：拿到 roomId 即可加入）
  // 内存 miss 时先尝试从磁盘恢复（闲置卸载后重进场景），避免覆盖历史数据
  ensureRoom(roomId: string, name?: string): Room {
    let room = this.rooms.get(roomId)
    if (room) return room

    const restored = loadRoomFromDisk(roomId)
    if (restored) {
      restored.users.forEach((u) => (u.online = false))
      this.rooms.set(roomId, restored)
      return restored
    }

    const now = Date.now()
    room = {
      id: roomId,
      name: name ?? `房间 ${roomId.slice(0, 4)}`,
      // 首个 upsertUser 加入时回填；空串表示尚无房主
      ownerId: '',
      users: [],
      expenses: [],
      createdAt: now,
      updatedAt: now,
    }
    this.rooms.set(roomId, room)
    this.notifyChange(roomId)
    return room
  }

  getRoom(roomId: string): Room | undefined {
    return this.rooms.get(roomId)
  }

  hasRoom(roomId: string): boolean {
    return this.rooms.has(roomId)
  }

  allRooms(): Room[] {
    return Array.from(this.rooms.values())
  }

  // 闲置卸载（M6）：仅清内存，磁盘文件保留
  removeRoom(roomId: string): void {
    this.rooms.delete(roomId)
  }

  // 启动恢复用：从磁盘灌入内存。不触发 notifyChange，否则会循环回写
  loadRoom(room: Room): void {
    room.users.forEach((u) => (u.online = false))
    this.rooms.set(room.id, room)
  }

  renameRoom(roomId: string, name: string): Room | undefined {
    const room = this.rooms.get(roomId)
    if (!room) return undefined
    room.name = name
    room.updatedAt = Date.now()
    this.notifyChange(roomId)
    return room
  }

  // 加入用户：同 userId 视为重连（更新 online 与 name），否则新建
  // 副作用：房间无房主时把首个新用户设为房主（覆盖 ensureRoom 留下的空串）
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
      this.notifyChange(roomId)
      return { user: existing, isNew: false }
    }
    const newUser: User = {
      id: user.id,
      name: user.name,
      online: true,
      joinedAt: Date.now(),
    }
    room.users.push(newUser)
    if (!room.ownerId) room.ownerId = newUser.id
    room.updatedAt = Date.now()
    this.notifyChange(roomId)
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
    this.notifyChange(roomId)
    return user
  }

  // 房主级联踢人：用户从 users 移除；该用户作为 payer 的 expense 整条删除（数据完整性）；
  // 其他 expense 的 participantIds 中的该 userId 也清掉。返回被删的 expenseIds 用于广播
  removeUserCascade(
    roomId: string,
    userId: string,
  ): {
    deletedExpenseIds: string[]
    deletedImageUrls: string[]
    updatedExpenses: Expense[]
  } | undefined {
    const room = this.rooms.get(roomId)
    if (!room) return undefined
    const idx = room.users.findIndex((u) => u.id === userId)
    if (idx === -1) return undefined

    const deletedExpenseIds: string[] = []
    const deletedImageUrls: string[] = []
    const updatedExpenses: Expense[] = []
    // 倒序遍历方便就地 splice
    // 被踢者作为 payer 或 creator 的整条删除（否则 creator 被踢后费用会锁死无人可编辑/删除）
    for (let i = room.expenses.length - 1; i >= 0; i--) {
      const exp = room.expenses[i]!
      if (exp.payerId === userId || exp.creatorId === userId) {
        deletedExpenseIds.push(exp.id)
        if (exp.imageUrl) deletedImageUrls.push(exp.imageUrl)
        room.expenses.splice(i, 1)
        continue
      }
      const before = exp.participantIds.length
      exp.participantIds = exp.participantIds.filter((pid) => pid !== userId)
      if (exp.participantIds.length !== before) updatedExpenses.push(exp)
    }

    room.users.splice(idx, 1)
    room.updatedAt = Date.now()
    this.notifyChange(roomId)
    return { deletedExpenseIds, deletedImageUrls, updatedExpenses }
  }

  // 添加费用项；id 由服务端生成（8 位 nanoid，房间内重复概率极低）
  addExpense(
    roomId: string,
    expense: {
      title: string
      amountCents: number
      payerId: string
      creatorId: string
      participantIds: string[]
      imageUrl?: string
    },
  ): Expense | undefined {
    const room = this.rooms.get(roomId)
    if (!room) return undefined
    const newExp: Expense = {
      id: nanoid(8),
      title: expense.title,
      amountCents: expense.amountCents,
      payerId: expense.payerId,
      creatorId: expense.creatorId,
      participantIds: [...expense.participantIds],
      createdAt: Date.now(),
    }
    if (expense.imageUrl) newExp.imageUrl = expense.imageUrl
    room.expenses.push(newExp)
    room.updatedAt = Date.now()
    this.notifyChange(roomId)
    return newExp
  }

  updateExpense(
    roomId: string,
    expenseId: string,
    patch: Partial<Pick<Expense, 'title' | 'amountCents' | 'imageUrl'>>,
  ): Expense | undefined {
    const room = this.rooms.get(roomId)
    if (!room) return undefined
    const exp = room.expenses.find((e) => e.id === expenseId)
    if (!exp) return undefined
    if (patch.title !== undefined) exp.title = patch.title
    if (patch.amountCents !== undefined) exp.amountCents = patch.amountCents
    // imageUrl 传空串表示移除；传非空表示替换；undefined 表示不改
    if (patch.imageUrl !== undefined) {
      if (patch.imageUrl === '') delete exp.imageUrl
      else exp.imageUrl = patch.imageUrl
    }
    room.updatedAt = Date.now()
    this.notifyChange(roomId)
    return exp
  }

  deleteExpense(roomId: string, expenseId: string): boolean {
    const room = this.rooms.get(roomId)
    if (!room) return false
    const idx = room.expenses.findIndex((e) => e.id === expenseId)
    if (idx === -1) return false
    room.expenses.splice(idx, 1)
    room.updatedAt = Date.now()
    this.notifyChange(roomId)
    return true
  }

  toggleExpenseParticipant(
    roomId: string,
    expenseId: string,
    userId: string,
  ): Expense | undefined {
    const room = this.rooms.get(roomId)
    if (!room) return undefined
    const exp = room.expenses.find((e) => e.id === expenseId)
    if (!exp) return undefined
    const idx = exp.participantIds.indexOf(userId)
    if (idx === -1) {
      exp.participantIds.push(userId)
    } else {
      exp.participantIds.splice(idx, 1)
    }
    room.updatedAt = Date.now()
    this.notifyChange(roomId)
    return exp
  }
}

export const roomStore = new RoomStore()
