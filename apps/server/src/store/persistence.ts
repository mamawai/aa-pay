import { promises as fs, readFileSync, existsSync } from 'node:fs'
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

// 统一的 JSON → Room 合法性校验 + 旧字段兜底
function parseAndMigrate(raw: unknown): Room | undefined {
  const room = raw as Room
  if (
    typeof room?.id !== 'string' ||
    typeof room.name !== 'string' ||
    !Array.isArray(room.users) ||
    !Array.isArray(room.expenses)
  ) {
    return undefined
  }
  // 旧数据兼容：早期版本 expense 没有 creatorId，回填为 payerId
  for (const exp of room.expenses) {
    if (typeof exp.creatorId !== 'string' || !exp.creatorId) {
      exp.creatorId = exp.payerId
    }
  }
  // 旧数据兼容：room 没有 ownerId，回填最早加入的用户；空房间留空串等首次 upsertUser 填
  if (typeof room.ownerId !== 'string' || !room.ownerId) {
    if (room.users.length === 0) {
      room.ownerId = ''
    } else {
      const earliest = [...room.users].sort((a, b) => a.joinedAt - b.joinedAt)[0]!
      room.ownerId = earliest.id
    }
  }
  return room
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

// 闲置卸载后重进时用：同步读取单个房间文件，命中即返回，否则 undefined。
// 之所以用同步 API：handler 链是同步的；文件 KB 级，偶发一次读不会成为瓶颈。
export function loadRoomFromDisk(roomId: string): Room | undefined {
  if (!VALID_ROOM_ID.test(roomId)) return undefined
  const file = path.join(DATA_DIR, `${roomId}.json`)
  if (!existsSync(file)) return undefined
  try {
    const content = readFileSync(file, 'utf8')
    return parseAndMigrate(JSON.parse(content))
  } catch (e) {
    console.warn(`[persistence] failed to load ${file}:`, e)
    return undefined
  }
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
      const room = parseAndMigrate(JSON.parse(content))
      if (room) rooms.push(room)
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
