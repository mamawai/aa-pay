// 房间内的用户
export interface User {
  id: string
  name: string
  online: boolean
  joinedAt: number
}

// 单笔费用：金额一律用分（整数），UI 层除以 100 显示
export interface Expense {
  id: string
  title: string
  amountCents: number
  payerId: string
  // 谁点的"添加费用"，仅 creator 可删除/编辑（与 payerId 解耦：A 帮 B 付款时 A 仍是 creator）
  creatorId: string
  participantIds: string[]
  // 凭证图片相对 URL（形如 /uploads/<roomId>/<file>）；无图时不存在
  imageUrl?: string
  createdAt: number
}

// 房间（服务端持久化的完整结构）
export interface Room {
  id: string
  name: string
  // 房主 = 第一个加入房间的人，仅房主可踢人；空字符串表示无房主（仅旧数据兼容期短暂出现）
  ownerId: string
  users: User[]
  expenses: Expense[]
  createdAt: number
  updatedAt: number
}

// 单笔最短转账
export interface Transfer {
  fromUserId: string
  toUserId: string
  amountCents: number
}

// 推送给客户端的房间快照：在 Room 基础上附带算好的 settlement
export interface RoomState {
  id: string
  name: string
  ownerId: string
  users: User[]
  expenses: Expense[]
  settlement: Transfer[]
}
