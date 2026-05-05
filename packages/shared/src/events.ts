import type { Expense, RoomState, Transfer, User } from './types'

// ack 回包统一形状：成功带数据，失败带错误信息
export type Ack<T> = { ok: true; data: T } | { ok: false; error: string }

// 客户端 → 服务端
export interface ClientToServerEvents {
  // 加入/创建房间；房间不存在时自动创建
  'room:join': (
    payload: { roomId: string; userId: string; userName: string },
    ack: (res: Ack<RoomState>) => void,
  ) => void

  'room:rename': (payload: { name: string }) => void

  'user:rename': (payload: { name: string }) => void

  // 房主踢人；不允许踢自己
  'user:remove': (payload: { userId: string }) => void

  // 创建费用；ack 返回新 expense.id
  'expense:create': (
    payload: {
      title: string
      amountCents: number
      payerId: string
      participantIds: string[]
      // 可选凭证图；通过先调 image:upload 拿到 url 再传入
      imageUrl?: string
    },
    ack: (res: Ack<{ id: string }>) => void,
  ) => void

  'expense:update': (payload: {
    id: string
    title?: string
    amountCents?: number
    // imageUrl 置空串表示移除图片；传新 url 表示替换
    imageUrl?: string
  }) => void

  'expense:delete': (payload: { id: string }) => void

  // 当前用户对某费用举手/取消举手（在 participantIds 里就移除，不在就加入）
  'expense:toggle-join': (payload: { id: string }) => void

  // 上传凭证图片（socket.io 原生二进制传输）；ack 回图片相对 URL
  'image:upload': (
    payload: { data: ArrayBuffer; mime: string; ext: string },
    ack: (res: Ack<{ url: string }>) => void,
  ) => void

  // 主动删图：用户在 Dialog 中取消/重选时调用，回收尚未引用到任何 expense 的孤儿图片
  // 只允许删当前房间下的图片，且不会校验是否被引用（前端只在创建流程中调用）
  'image:delete': (payload: { url: string }) => void
}

// 服务端 → 客户端
export interface ServerToClientEvents {
  // 首次加入/重连时推送完整状态
  'room:state': (state: RoomState) => void

  // 房间元数据变化（目前只有 name）
  'room:meta-changed': (payload: { name: string }) => void

  // 用户增/改/上下线统一用这个事件（按 id upsert）
  'user:changed': (user: User) => void

  // 用户被房主移除：被删者前端踢回首页，其他人从列表清掉
  'user:removed': (payload: { userId: string }) => void

  // 费用增/改（按 id upsert）
  'expense:changed': (expense: Expense) => void

  'expense:deleted': (payload: { id: string }) => void

  // 任意费用变更后服务端重算并推送最新结算路径
  'settlement:update': (transfers: Transfer[]) => void

  // 通用错误（非 ack 类型的运行时错误）
  error: (message: string) => void
}
