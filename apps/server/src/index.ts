import 'dotenv/config'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import type { ClientToServerEvents, ServerToClientEvents } from '@aa-pay/shared'
import { registerRoomHandlers } from './handlers/room'
import { registerExpenseHandlers } from './handlers/expense'
import { registerConnectionHandlers } from './handlers/connection'
import { roomStore } from './store/roomStore'
import { flushPendingWrites, loadAllRoomsFromDisk } from './store/persistence'
import { startCleanupTimer, stopCleanupTimer } from './store/cleanup'

const PORT = Number(process.env.PORT ?? 4000)
const CORS_ORIGIN =
  process.env.CORS_ORIGIN?.split(',').map((s) => s.trim()).filter(Boolean) ?? [
    'http://localhost:3000',
  ]

// 极简健康检查 + 占位 404
const httpServer = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ ok: true, ts: Date.now() }))
    return
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' })
  res.end('Not Found')
})

const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: { origin: CORS_ORIGIN, methods: ['GET', 'POST'] },
})

io.on('connection', (socket) => {
  console.log(`[ws] connected: ${socket.id}`)
  registerRoomHandlers(io, socket)
  registerExpenseHandlers(io, socket)
  registerConnectionHandlers(io, socket)
})

async function bootstrap(): Promise<void> {
  // 启动时一次性从磁盘加载所有房间到内存
  const persistedRooms = await loadAllRoomsFromDisk()
  for (const r of persistedRooms) roomStore.loadRoom(r)
  console.log(`[server] restored ${persistedRooms.length} room(s) from disk`)

  startCleanupTimer()

  httpServer.listen(PORT, () => {
    console.log(`[server] listening on http://localhost:${PORT}`)
    console.log(`[server] CORS origins: ${CORS_ORIGIN.join(', ')}`)
  })
}

void bootstrap().catch((e) => {
  console.error('[server] bootstrap failed:', e)
  process.exit(1)
})

// 优雅关闭：先停定时器，再 flush 落盘，再关 io/http
const shutdown = async (signal: string): Promise<void> => {
  console.log(`[server] received ${signal}, shutting down...`)
  stopCleanupTimer()
  await flushPendingWrites(roomStore.allRooms())
  io.close(() => {
    httpServer.close(() => {
      console.log('[server] closed')
      process.exit(0)
    })
  })
}
process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
