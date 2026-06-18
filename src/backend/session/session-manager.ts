import { Session, Message, SessionOptions } from './types'

let counter = 0

function generateId(): string {
  return `session_${Date.now()}_${++counter}`
}

export interface HydrateData {
  id: string
  createdAt?: number
  agentPrompt?: string
  auditPrompt?: string
  reflectionEnabled?: boolean
  messages?: Message[]
}

export interface SessionManager {
  createSession(options?: SessionOptions): Session
  hydrateSession(data: HydrateData): Session
  getSession(id: string): Session | null
  listSessions(): Session[]
  appendMessage(sessionId: string, message: Message): void
  updateSessionTemplate(sessionId: string, options: SessionOptions): void
  closeSession(sessionId: string): void
}

export function createSessionManager(): SessionManager {
  const sessions = new Map<string, Session>()

  return {
    createSession(options?: SessionOptions): Session {
      const session: Session = {
        id: generateId(),
        messages: [],
        createdAt: Date.now(),
        reflectionEnabled: options?.reflectionEnabled ?? true,
      }
      if (options?.agentPrompt) session.agentPrompt = options.agentPrompt
      if (options?.auditPrompt) session.auditPrompt = options.auditPrompt
      sessions.set(session.id, session)
      return session
    },

    hydrateSession(data: HydrateData): Session {
      const existing = sessions.get(data.id)
      if (existing) return existing
      const session: Session = {
        id: data.id,
        messages: data.messages ? [...data.messages] : [],
        createdAt: data.createdAt ?? Date.now(),
        reflectionEnabled: data.reflectionEnabled ?? true,
      }
      if (data.agentPrompt) session.agentPrompt = data.agentPrompt
      if (data.auditPrompt) session.auditPrompt = data.auditPrompt
      sessions.set(session.id, session)
      return session
    },

    getSession(id: string): Session | null {
      return sessions.get(id) ?? null
    },

    listSessions(): Session[] {
      return Array.from(sessions.values())
    },

    appendMessage(sessionId: string, message: Message): void {
      const session = sessions.get(sessionId)
      if (!session) throw new Error(`Session ${sessionId} not found`)

      if (session.messages.length === 0 && message.role === 'user' && session.agentPrompt) {
        session.messages.push({ role: 'system', content: session.agentPrompt })
      }
      session.messages.push(message)
    },

    updateSessionTemplate(sessionId: string, options: SessionOptions): void {
      const session = sessions.get(sessionId)
      if (!session) throw new Error(`Session ${sessionId} not found`)
      if (options.agentPrompt !== undefined) session.agentPrompt = options.agentPrompt
      if (options.auditPrompt !== undefined) session.auditPrompt = options.auditPrompt
      if (options.reflectionEnabled !== undefined) session.reflectionEnabled = options.reflectionEnabled
    },

    closeSession(sessionId: string): void {
      sessions.delete(sessionId)
    },
  }
}
