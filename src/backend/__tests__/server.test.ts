import { describe, it, expect, afterEach } from 'vitest'
import { WebSocket } from 'ws'
import { createServer, ChatAgentServer } from '../server'

describe('WebSocket server', () => {
  let server: ChatAgentServer

  afterEach(() => {
    server?.close()
  })

  it('starts and accepts WebSocket connections', async () => {
    server = createServer({ port: 0 })
    const address = server.address()
    expect(address).toBeTruthy()

    const ws = new WebSocket(`ws://localhost:${address!.port}`)
    await new Promise<void>((resolve, reject) => {
      ws.on('open', () => {
        expect(ws.readyState).toBe(WebSocket.OPEN)
        ws.close()
        resolve()
      })
      ws.on('error', reject)
    })
  })

  it('responds to ping with pong', async () => {
    server = createServer({ port: 0 })
    const address = server.address()!

    const ws = new WebSocket(`ws://localhost:${address.port}`)
    await new Promise<void>((resolve, reject) => {
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'ping' }))
      })
      ws.on('message', (data) => {
        const msg = JSON.parse(data.toString())
        if (msg.type === 'pong') {
          ws.close()
          resolve()
        }
      })
      ws.on('error', reject)
      setTimeout(() => { ws.close(); reject(new Error('timeout')) }, 5000)
    })
  })
})
