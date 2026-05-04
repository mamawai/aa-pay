import 'dotenv/config'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import type { ClientToServerEvents, ServerToClientEvents } from '@aa-pay/shared'
import { registerRoomHandlers } from './handlers/room'
import { registerExpenseHandlers } from './handlers/expense'
import { registerConnectionHandlers } from './handlers/connection'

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

httpServer.listen(PORT, () => {
  console.log(`[server] listening on http://localhost:${PORT}`)
  console.log(`[server] CORS origins: ${CORS_ORIGIN.join(', ')}`)
})

// 优雅关闭：收到信号时停止接受新连接，已建立的连接保留到客户端断开
const shutdown = (signal: string) => {
  console.log(`[server] received ${signal}, shutting down...`)
  io.close(() => {
    httpServer.close(() => {
      console.log('[server] closed')
      process.exit(0)
    })
  })
}
process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
