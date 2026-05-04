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
  participantIds: string[]
  createdAt: number
}

// 房间（服务端持久化的完整结构）
export interface Room {
  id: string
  name: string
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
  users: User[]
  expenses: Expense[]
  settlement: Transfer[]
}
