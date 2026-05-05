import type { Room, RoomState, Transfer } from '@aa-pay/shared'
import { settle } from './settlement'
import { roomStore } from '../store/roomStore'

// 把 Room（内部存储）转成 RoomState（推给客户端的快照），含算好的最短转账路径
export function computeRoomState(room: Room): RoomState {
  return {
    id: room.id,
    name: room.name,
    ownerId: room.ownerId,
    users: room.users,
    expenses: room.expenses,
    settlement: settle(room.users, room.expenses),
  }
}

// 算某房间当前的最短转账路径（用于费用变更后单独广播 settlement:update）
export function computeSettlement(roomId: string): Transfer[] {
  const room = roomStore.getRoom(roomId)
  if (!room) return []
  return settle(room.users, room.expenses)
}
