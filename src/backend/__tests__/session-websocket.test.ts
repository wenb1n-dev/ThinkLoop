import { describe, it, expect, afterEach } from 'vitest'
import { WebSocket } from 'ws'
import { createServer, ChatAgentServer } from '../server'
import { createSessionManager } from '../session/session-manager'
import type { ExecutorProvider, AuditorProvider } from '../api-provider'

const MOCK_EXECUTOR: ExecutorProvider = {
  id: 'mock-exec',
  async ask(question: string) {
    return { content: `Answer: ${question}` }
  },
}

const MOCK_AUDITOR: AuditorProvider = {
  id: 'mock-audit',
  async audit() {
    return { issues: [], overall_score: 10, verdict: 'pass' }
  },
}

describe('Session WebSocket integration', () => {
  let server: ChatAgentServer

  afterEach(() => {
    server?.close()
  })

  it('creates a session on list', async () => {
    const sm = createSessionManager()
    server = createServer({
      port: 0,
      sessionManager: sm,
      executorOverride: MOCK_EXECUTOR,
      auditorOverride: MOCK_AUDITOR,
    })
    const address = server.address()!

    const ws = new WebSocket(`ws://localhost:${address.port}`)

    const messages: any[] = []
    await new Promise<void>((resolve, reject) => {
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'session:list' }))
      })

      ws.on('message', (data) => {
        messages.push(JSON.parse(data.toString()))
        const last = messages[messages.length - 1]
        if (last.type === 'session:list') {
          ws.close()
          resolve()
        }
      })

      ws.on('error', reject)
      setTimeout(() => { ws.close(); reject(new Error('timeout')) }, 2000)
    })

    const sessionList = messages.find(m => m.type === 'session:list')
    expect(sessionList).toBeDefined()
    expect(sessionList!.sessions.length).toBe(1)
  })

  it('completes a chat cycle', async () => {
    const sm = createSessionManager()
    const session = sm.createSession()

    server = createServer({
      port: 0,
      sessionManager: sm,
      executorOverride: MOCK_EXECUTOR,
      auditorOverride: MOCK_AUDITOR,
    })
    const address = server.address()!

    const ws = new WebSocket(`ws://localhost:${address.port}`)

    const events: any[] = []
    let cycleStarted = false
    await new Promise<void>((resolve, reject) => {
      ws.on('open', () => {
        ws.send(JSON.stringify({
          type: 'chat:message',
          sessionId: session.id,
          content: 'Hello',
        }))
      })

      ws.on('message', (data) => {
        const msg = JSON.parse(data.toString())
        if (msg.type === 'config:updated' || msg.type === 'template:list' || msg.type === 'prompt:list') return
        if (msg.type === 'cycle:start') cycleStarted = true
        if (!cycleStarted) return
        events.push(msg)

        if (msg.type === 'cycle:complete') {
          ws.close()
          resolve()
        }
      })

      ws.on('error', reject)
      setTimeout(() => { ws.close(); reject(new Error('timeout')) }, 5000)
    })

    expect(events.length).toBeGreaterThan(0)
    const startEvent = events.find(e => e.type === 'cycle:start')
    expect(startEvent).toBeDefined()
    expect(startEvent!.totalCycles).toBe(2)
  })
})
