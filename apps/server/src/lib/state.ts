import type { Room, RoomState } from '@aa-pay/shared'

// 把 Room（内部存储）转成 RoomState（推给客户端的快照）
// settlement 字段在 M5 接入算法；当前先返回空数组
export function computeRoomState(room: Room): RoomState {
  return {
    id: room.id,
    name: room.name,
    users: room.users,
    expenses: room.expenses,
    settlement: [], // TODO(M5): 接入 settle()
  }
}
