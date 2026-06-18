import { describe, it, expect, afterEach, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { WebSocketServer } from 'ws'
import http from 'http'
import App from '../App'
import type { ServerMessage } from '../../shared/types'

function createTestServer(onConnection?: (send: (msg: ServerMessage | any) => void) => void): { port: number; close: () => void } {
  const server = http.createServer()
  const wss = new WebSocketServer({ server })

  wss.on('connection', (ws) => {
    const send = (msg: ServerMessage | any) => ws.send(JSON.stringify(msg))
    onConnection?.(send)
  })

  server.listen(0)
  const addr = server.address() as { port: number }
  return { port: addr.port, close: () => { wss.close(); server.close() } }
}

describe('App', () => {
  let testServer: { port: number; close: () => void }

  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    testServer?.close()
    localStorage.clear()
  })

  it('shows connected status when WebSocket connects', async () => {
    testServer = createTestServer()
    render(<App wsUrl={`ws://localhost:${testServer.port}`} />)

    expect(await screen.findByText(/WebSocket: 已连接/)).toBeInTheDocument()
  })

  it('keeps all audit reports when cycle completes immediately after reports', async () => {
    testServer = createTestServer((send) => {
      setTimeout(() => send({ type: 'session:list', sessions: [{ id: 's1', createdAt: Date.now() }] }), 0)
      setTimeout(() => send({ type: 'cycle:start', totalCycles: 2, sessionId: 's1' }), 5)
      setTimeout(() => send({
        type: 'audit:report',
        sessionId: 's1',
        round: 1,
        report: { issues: [], overall_score: 7, verdict: 'needs_improvement' },
      }), 10)
      setTimeout(() => send({
        type: 'audit:report',
        sessionId: 's1',
        round: 2,
        report: { issues: [], overall_score: 9, verdict: 'pass' },
      }), 15)
      setTimeout(() => send({ type: 'cycle:complete', sessionId: 's1', finalAnswer: '最终回答', rounds: [] }), 20)
    })

    render(<App wsUrl={`ws://localhost:${testServer.port}`} />)

    expect(await screen.findByText('审核报告 (2 轮)')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByText(/第 1 轮/)).toBeInTheDocument()
      expect(screen.getByText(/第 2 轮/)).toBeInTheDocument()
    })
  })

  it('beforeunload handler saves latest sessions (not stale closure)', async () => {
    localStorage.setItem('chat-agent-sessions', JSON.stringify([
      { id: 'sA', createdAt: Date.now() - 1000, messages: [{ role: 'user', content: 'A 的问题' }, { role: 'assistant', content: 'A 的回答' }] },
    ]))

    let messageSender: ((msg: any) => void) | undefined
    testServer = createTestServer((send) => { messageSender = send })

    render(<App wsUrl={`ws://localhost:${testServer.port}`} />)

    await waitFor(() => expect(messageSender).toBeDefined())

    messageSender!({ type: 'session:list', sessions: [{ id: 'sA', createdAt: Date.now() - 1000 }] })

    await new Promise((r) => setTimeout(r, 50))

    messageSender!({ type: 'session:created', sessionId: 'sB' })

    await new Promise((r) => setTimeout(r, 50))

    messageSender!({ type: 'cycle:complete', sessionId: 'sB', finalAnswer: 'B 的回答', rounds: [] })

    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('chat-agent-sessions') || '[]')
      const sB = stored.find((s: any) => s.id === 'sB')
      expect(sB?.messages?.length).toBeGreaterThan(0)
    }, { timeout: 3000 })

    window.dispatchEvent(new Event('beforeunload'))

    const stored = JSON.parse(localStorage.getItem('chat-agent-sessions') || '[]')
    expect(stored.find((s: any) => s.id === 'sA')).toBeDefined()
    const sBPreserved = stored.find((s: any) => s.id === 'sB')
    expect(sBPreserved).toBeDefined()
    expect(sBPreserved.messages.length).toBeGreaterThan(0)
    expect(sBPreserved.messages.find((m: any) => m.content === 'B 的回答')).toBeDefined()
  })

  it('preserves messages from all locally stored sessions on refresh', async () => {
    const seeded = [
      { id: 'sA', createdAt: Date.now() - 1000, messages: [{ role: 'user', content: 'A 的问题' }] },
      { id: 'sB', createdAt: Date.now(), messages: [{ role: 'user', content: 'B 的问题' }, { role: 'assistant', content: 'B 的回答' }] },
    ]
    localStorage.setItem('chat-agent-sessions', JSON.stringify(seeded))

    testServer = createTestServer((send) => {
      setTimeout(() => send({ type: 'session:list', sessions: [{ id: 'sC', createdAt: Date.now() }] }), 0)
    })

    render(<App wsUrl={`ws://localhost:${testServer.port}`} />)

    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('chat-agent-sessions') || '[]')
      const sB = stored.find((s: any) => s.id === 'sB')
      expect(sB).toBeDefined()
      expect(sB.messages).toHaveLength(2)
      expect(sB.messages[1].content).toBe('B 的回答')
    })
  })

  it('keeps input enabled on an idle session while another session has a running cycle', async () => {
    let messageSender: ((msg: any) => void) | undefined
    testServer = createTestServer((send) => { messageSender = send })

    const { container } = render(<App wsUrl={`ws://localhost:${testServer.port}`} />)

    await waitFor(() => expect(messageSender).toBeDefined())

    messageSender!({ type: 'session:list', sessions: [
      { id: 'sA', createdAt: Date.now() - 1000 },
      { id: 'sB', createdAt: Date.now() },
    ]})

    await waitFor(() => {
      expect(container.querySelectorAll('.session-item').length).toBe(2)
    })

    messageSender!({ type: 'cycle:start', sessionId: 'sA', totalCycles: 2 })
    messageSender!({ type: 'executor:generating', sessionId: 'sA', round: 1, step: 'initial' })

    await new Promise((r) => setTimeout(r, 50))

    const items = container.querySelectorAll('.session-item')
    fireEvent.click(items[1])

    const textarea = await screen.findByPlaceholderText(/输入消息/) as HTMLTextAreaElement
    expect(textarea.disabled).toBe(false)
  })

  it('routes cycle:complete to the correct session, not the active one', async () => {
    let messageSender: ((msg: any) => void) | undefined
    testServer = createTestServer((send) => { messageSender = send })

    const { container } = render(<App wsUrl={`ws://localhost:${testServer.port}`} />)
    await waitFor(() => expect(messageSender).toBeDefined())

    messageSender!({ type: 'session:list', sessions: [
      { id: 'sA', createdAt: Date.now() - 1000 },
      { id: 'sB', createdAt: Date.now() },
    ]})

    await waitFor(() => {
      expect(container.querySelectorAll('.session-item').length).toBe(2)
    })

    messageSender!({ type: 'cycle:start', sessionId: 'sB', totalCycles: 1 })
    messageSender!({ type: 'cycle:complete', sessionId: 'sB', finalAnswer: 'sB 的回答', rounds: [] })

    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('chat-agent-sessions') || '[]')
      const sB = stored.find((s: any) => s.id === 'sB')
      expect(sB?.messages?.length).toBeGreaterThan(0)
      expect(sB.messages[0].content).toBe('sB 的回答')
    })

    const stored = JSON.parse(localStorage.getItem('chat-agent-sessions') || '[]')
    const sA = stored.find((s: any) => s.id === 'sA')
    expect(sA?.messages?.length || 0).toBe(0)
  })
})
