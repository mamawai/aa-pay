import { useEffect, useRef, useState } from 'react'
import type { Expense, RoomState, Transfer, User } from '@aa-pay/shared'
import { getSocket, type AppSocket } from '@/lib/socket'

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error'

export interface UseRoomResult {
  state: RoomState | null
  status: ConnectionStatus
  error: string | null
  socket: AppSocket
}

// 维护一个房间的本地状态：连接 → 加入 → 监听所有 S→C 事件，按 id upsert
export function useRoom(roomId: string, userId: string, userName: string): UseRoomResult {
  const [state, setState] = useState<RoomState | null>(null)
  const [status, setStatus] = useState<ConnectionStatus>('connecting')
  const [error, setError] = useState<string | null>(null)
  const socketRef = useRef<AppSocket>(getSocket())

  useEffect(() => {
    const socket = socketRef.current

    const join = () => {
      socket.emit('room:join', { roomId, userId, userName }, (res) => {
        if (res.ok) {
          setState(res.data)
          setError(null)
        } else {
          setError(res.error)
        }
      })
    }

    const onConnect = () => {
      setStatus('connected')
      setError(null)
      join()
    }
    const onDisconnect = () => setStatus('disconnected')
    const onConnectError = (e: Error) => {
      setStatus('error')
      setError(e.message)
    }

    const onRoomState = (s: RoomState) => setState(s)
    const onRoomMeta = (m: { name: string }) =>
      setState((prev) => (prev ? { ...prev, name: m.name } : prev))
    const onUserChanged = (user: User) =>
      setState((prev) => {
        if (!prev) return prev
        const exists = prev.users.some((u) => u.id === user.id)
        const users = exists
          ? prev.users.map((u) => (u.id === user.id ? user : u))
          : [...prev.users, user]
        return { ...prev, users }
      })
    const onExpenseChanged = (exp: Expense) =>
      setState((prev) => {
        if (!prev) return prev
        const exists = prev.expenses.some((e) => e.id === exp.id)
        const expenses = exists
          ? prev.expenses.map((e) => (e.id === exp.id ? exp : e))
          : [...prev.expenses, exp]
        return { ...prev, expenses }
      })
    const onExpenseDeleted = ({ id }: { id: string }) =>
      setState((prev) =>
        prev ? { ...prev, expenses: prev.expenses.filter((e) => e.id !== id) } : prev,
      )
    const onSettlementUpdate = (transfers: Transfer[]) =>
      setState((prev) => (prev ? { ...prev, settlement: transfers } : prev))
    const onError = (msg: string) => setError(msg)

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('connect_error', onConnectError)
    socket.on('room:state', onRoomState)
    socket.on('room:meta-changed', onRoomMeta)
    socket.on('user:changed', onUserChanged)
    socket.on('expense:changed', onExpenseChanged)
    socket.on('expense:deleted', onExpenseDeleted)
    socket.on('settlement:update', onSettlementUpdate)
    socket.on('error', onError)

    if (socket.connected) {
      setStatus('connected')
      join()
    } else {
      setStatus('connecting')
      socket.connect()
    }

    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('connect_error', onConnectError)
      socket.off('room:state', onRoomState)
      socket.off('room:meta-changed', onRoomMeta)
      socket.off('user:changed', onUserChanged)
      socket.off('expense:changed', onExpenseChanged)
      socket.off('expense:deleted', onExpenseDeleted)
      socket.off('settlement:update', onSettlementUpdate)
      socket.off('error', onError)
      // 不主动 disconnect：单例 socket 跨页面复用，避免反复重连
    }
  }, [roomId, userId, userName])

  return { state, status, error, socket: socketRef.current }
}
