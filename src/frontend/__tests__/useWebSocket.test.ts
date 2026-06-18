import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { WebSocketServer, WebSocket } from 'ws'
import http from 'http'
import { useWebSocket } from '../useWebSocket'

function createTestServer(): { port: number; close: () => void } {
  const server = http.createServer()
  const wss = new WebSocketServer({ server })
  server.listen(0)
  const addr = server.address() as { port: number }
  return {
    port: addr.port,
    close: () => { wss.close(); server.close() },
  }
}

describe('useWebSocket', () => {
  let testServer: { port: number; close: () => void }

  beforeEach(() => {
    testServer = createTestServer()
  })

  afterEach(() => {
    testServer.close()
  })

  it('starts in connecting state', () => {
    const { result } = renderHook(() =>
      useWebSocket(`ws://localhost:${testServer.port}`)
    )
    expect(result.current.status).toBe('connecting')
  })

  it('transitions to connected on server accept', async () => {
    const { result } = renderHook(() =>
      useWebSocket(`ws://localhost:${testServer.port}`)
    )

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100))
    })

    expect(result.current.status).toBe('connected')
  })
})
