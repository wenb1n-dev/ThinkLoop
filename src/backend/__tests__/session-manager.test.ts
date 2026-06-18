import { describe, it, expect } from 'vitest'
import { createSessionManager } from '../session/session-manager'

describe('SessionManager', () => {
  it('creates a session with unique ID', () => {
    const sm = createSessionManager()
    const session = sm.createSession()
    expect(session.id).toBeTruthy()
    expect(typeof session.id).toBe('string')
    expect(session.messages).toEqual([])
  })

  it('returns null for unknown session', () => {
    const sm = createSessionManager()
    expect(sm.getSession('non-existent')).toBeNull()
  })

  it('retrieves a created session', () => {
    const sm = createSessionManager()
    const created = sm.createSession()
    const retrieved = sm.getSession(created.id)
    expect(retrieved).toEqual(created)
  })

  it('appends a message to session history', () => {
    const sm = createSessionManager()
    const session = sm.createSession()
    sm.appendMessage(session.id, { role: 'user', content: 'Hello' })
    const updated = sm.getSession(session.id)!
    expect(updated.messages).toHaveLength(1)
    expect(updated.messages[0]).toEqual({ role: 'user', content: 'Hello' })
  })

  it('generates unique IDs for each session', () => {
    const sm = createSessionManager()
    const s1 = sm.createSession()
    const s2 = sm.createSession()
    expect(s1.id).not.toBe(s2.id)
  })

  it('lists all sessions', () => {
    const sm = createSessionManager()
    sm.createSession()
    sm.createSession()
    sm.createSession()
    expect(sm.listSessions()).toHaveLength(3)
  })

  it('closes a session and removes it from list', () => {
    const sm = createSessionManager()
    const s1 = sm.createSession()
    sm.createSession()
    sm.closeSession(s1.id)
    expect(sm.getSession(s1.id)).toBeNull()
    expect(sm.listSessions()).toHaveLength(1)
  })
})
