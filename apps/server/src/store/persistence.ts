import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { Room } from '@aa-pay/shared'

const DATA_DIR = path.resolve(process.env.DATA_DIR ?? './data')
const DEBOUNCE_MS = 1000

// 防路径遍历：roomId 必须是 url-safe 字符
const VALID_ROOM_ID = /^[a-zA-Z0-9_-]+$/

// 每个房间一个 debounce timer：1 秒内多次变更只触发一次落盘
const debounceTimers = new Map<string, NodeJS.Timeout>()

async function ensureDataDir(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true })
}

function fileOf(roomId: string): string {
  if (!VALID_ROOM_ID.test(roomId)) throw new Error(`invalid roomId: ${roomId}`)
  return path.join(DATA_DIR, `${roomId}.json`)
}

async function writeRoomToDisk(room: Room): Promise<void> {
  await ensureDataDir()
  // online 字段不持久化（重启后语义无效），落盘时全部置 false
  const snapshot: Room = {
    ...room,
    users: room.users.map((u) => ({ ...u, online: false })),
  }
  const json = JSON.stringify(snapshot, null, 2)
  await fs.writeFile(fileOf(room.id), json, 'utf8')
}

// debounce 入口：store 每次写操作后调用
export function persistRoomDebounced(room: Room): void {
  const existing = debounceTimers.get(room.id)
  if (existing) clearTimeout(existing)
  const timer = setTimeout(() => {
    debounceTimers.delete(room.id)
    void writeRoomToDisk(room).catch((e) => {
      console.error(`[persistence] write failed for ${room.id}:`, e)
    })
  }, DEBOUNCE_MS)
  debounceTimers.set(room.id, timer)
}

// 启动时一次性扫描磁盘，加载所有房间
export async function loadAllRoomsFromDisk(): Promise<Room[]> {
  await ensureDataDir()
  const files = await fs.readdir(DATA_DIR)
  const rooms: Room[] = []
  for (const file of files) {
    if (!file.endsWith('.json')) continue
    try {
      const content = await fs.readFile(path.join(DATA_DIR, file), 'utf8')
      const room = JSON.parse(content) as Room
      // 简单形状校验，防止脏数据让进程崩
      if (
        typeof room.id === 'string' &&
        typeof room.name === 'string' &&
        Array.isArray(room.users) &&
        Array.isArray(room.expenses)
      ) {
        rooms.push(room)
      }
    } catch (e) {
      console.warn(`[persistence] failed to load ${file}:`, e)
    }
  }
  return rooms
}

// 进程退出前 flush 所有 pending 写盘
export async function flushPendingWrites(rooms: Room[]): Promise<void> {
  for (const t of debounceTimers.values()) clearTimeout(t)
  debounceTimers.clear()
  await Promise.all(
    rooms.map((r) =>
      writeRoomToDisk(r).catch((e) =>
        console.error(`[persistence] flush failed for ${r.id}:`, e),
      ),
    ),
  )
}
