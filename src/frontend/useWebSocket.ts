import { useEffect, useRef, useState, useCallback } from 'react'
import type { ServerMessage, ClientMessage } from '../shared/types'

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected'

interface UseWebSocketOptions {
  onMessage?: (msg: ServerMessage) => void
}

interface UseWebSocketReturn {
  status: ConnectionStatus
  send: (msg: ClientMessage) => void
}

export function useWebSocket(url: string, options?: UseWebSocketOptions): UseWebSocketReturn {
  const [status, setStatus] = useState<ConnectionStatus>('connecting')
  const wsRef = useRef<WebSocket | null>(null)
  const onMessageRef = useRef<((msg: ServerMessage) => void) | undefined>(undefined)

  onMessageRef.current = options?.onMessage

  useEffect(() => {
    const ws = new WebSocket(url)
    wsRef.current = ws

    ws.onopen = () => setStatus('connected')
    ws.onclose = () => setStatus('disconnected')
    ws.onerror = () => setStatus('disconnected')

    ws.onmessage = (event) => {
      const msg: ServerMessage = JSON.parse(event.data)
      onMessageRef.current?.(msg)
    }

    return () => {
      ws.close()
      wsRef.current = null
    }
  }, [url])

  const send = useCallback((msg: ClientMessage) => {
    wsRef.current?.send(JSON.stringify(msg))
  }, [])

  return { status, send }
}
