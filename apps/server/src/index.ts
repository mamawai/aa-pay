import 'dotenv/config'
import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { Server } from 'socket.io'
import type { ClientToServerEvents, ServerToClientEvents } from '@aa-pay/shared'
import { registerRoomHandlers } from './handlers/room'
import { registerExpenseHandlers } from './handlers/expense'
import { registerConnectionHandlers } from './handlers/connection'
import { roomStore } from './store/roomStore'
import { flushPendingWrites, loadAllRoomsFromDisk } from './store/persistence'
import { startCleanupTimer, stopCleanupTimer } from './store/cleanup'
import { mimeOfExt, resolveUploadPath } from './store/imageStore'

const PORT = Number(process.env.PORT ?? 4000)
const CORS_ORIGIN =
  process.env.CORS_ORIGIN?.split(',').map((s) => s.trim()).filter(Boolean) ?? [
    'http://localhost:3000',
  ]

// 静态图片 CORS：照 socket 的 CORS 白名单一起开，支持 <img> 跨域加载
function setCors(res: import('node:http').ServerResponse, origin: string | undefined): void {
  if (origin && CORS_ORIGIN.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
  }
}

const httpServer = createServer(async (req, res) => {
  const origin = req.headers.origin
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ ok: true, ts: Date.now() }))
    return
  }

  // 凭证图片静态服务：只放行 /uploads/<roomId>/<file> 合法形状
  if (req.url?.startsWith('/uploads/')) {
    const full = resolveUploadPath(req.url)
    if (!full) {
      res.writeHead(404)
      res.end('Not Found')
      return
    }
    try {
      const info = await stat(full)
      if (!info.isFile()) throw new Error('not a file')
      setCors(res, origin)
      res.writeHead(200, {
        'Content-Type': mimeOfExt(full),
        'Content-Length': info.size,
        // 图片命名包含 nanoid，内容稳定，可强缓存 7 天
        'Cache-Control': 'public, max-age=604800, immutable',
      })
      createReadStream(full).pipe(res)
    } catch {
      res.writeHead(404)
      res.end('Not Found')
    }
    return
  }

  res.writeHead(404, { 'Content-Type': 'text/plain' })
  res.end('Not Found')
})

const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: { origin: CORS_ORIGIN, methods: ['GET', 'POST'] },
  // 图片走二进制，放宽默认 1MB 限制到 12MB（含协议开销）
  maxHttpBufferSize: 12 * 1024 * 1024,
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
