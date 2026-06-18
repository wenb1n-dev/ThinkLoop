import { describe, it, expect } from 'vitest'
import { createSessionManager } from '../session/session-manager'

describe('SessionManager — template fields', () => {
  it('creates session with reflectionEnabled defaulting to true', () => {
    const sm = createSessionManager()
    const session = sm.createSession()
    expect(session.reflectionEnabled).toBe(true)
  })

  it('creates session with custom agentPrompt and auditPrompt', () => {
    const sm = createSessionManager()
    const session = sm.createSession({
      agentPrompt: '你是一个专家',
      auditPrompt: '审核以下内容：{{TEXT}}',
    })
    expect(session.agentPrompt).toBe('你是一个专家')
    expect(session.auditPrompt).toBe('审核以下内容：{{TEXT}}')
  })

  it('creates session with reflectionEnabled set to false', () => {
    const sm = createSessionManager()
    const session = sm.createSession({ reflectionEnabled: false })
    expect(session.reflectionEnabled).toBe(false)
  })

  it('updates session prompts and reflection flag', () => {
    const sm = createSessionManager()
    const session = sm.createSession()
    sm.updateSessionTemplate(session.id, {
      agentPrompt: '新智能体',
      auditPrompt: '新审核：{{TEXT}}',
      reflectionEnabled: false,
    })
    const updated = sm.getSession(session.id)!
    expect(updated.agentPrompt).toBe('新智能体')
    expect(updated.auditPrompt).toBe('新审核：{{TEXT}}')
    expect(updated.reflectionEnabled).toBe(false)
  })

  it('injects agent prompt as first system message in a session', () => {
    const sm = createSessionManager()
    const session = sm.createSession({
      agentPrompt: '你是一个数学专家',
    })
    sm.appendMessage(session.id, { role: 'user', content: '1+1=?' })
    const msgs = sm.getSession(session.id)!.messages
    expect(msgs[0]).toEqual({ role: 'system', content: '你是一个数学专家' })
    expect(msgs[1]).toEqual({ role: 'user', content: '1+1=?' })
  })

  it('does not inject agent prompt when agentPrompt is empty', () => {
    const sm = createSessionManager()
    const session = sm.createSession({ agentPrompt: '' })
    sm.appendMessage(session.id, { role: 'user', content: 'hello' })
    const msgs = sm.getSession(session.id)!.messages
    expect(msgs.length).toBe(1)
    expect(msgs[0].role).toBe('user')
  })
})
