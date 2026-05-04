import { roomStore } from './roomStore'
import { sessionStore } from './sessionStore'

const ROOM_IDLE_MS = Number(process.env.ROOM_IDLE_MS ?? 5 * 60 * 1000)
const CHECK_INTERVAL_MS = 60 * 1000

let timer: NodeJS.Timeout | undefined

// 每分钟扫一次内存房间：无任何活跃 socket 且 updatedAt 距今超过阈值则卸载
// 磁盘文件保留，重新加入时由启动加载或下次需要恢复（当前实现：仅启动时全量加载）
export function startCleanupTimer(): void {
  if (timer) return
  timer = setInterval(() => {
    const now = Date.now()
    for (const room of roomStore.allRooms()) {
      if (sessionStore.hasAnySocket(room.id)) continue
      if (now - room.updatedAt < ROOM_IDLE_MS) continue
      console.log(`[cleanup] unloading idle room: ${room.id}`)
      roomStore.removeRoom(room.id)
    }
  }, CHECK_INTERVAL_MS)
  // 不阻塞进程退出
  timer.unref?.()
}

export function stopCleanupTimer(): void {
  if (timer) {
    clearInterval(timer)
    timer = undefined
  }
}
