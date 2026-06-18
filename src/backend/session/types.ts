export interface Message {
  role: 'user' | 'assistant' | 'system'
  content: string
}

export interface SessionOptions {
  agentPrompt?: string
  auditPrompt?: string
  reflectionEnabled?: boolean
}

export interface Session {
  id: string
  messages: Message[]
  createdAt: number
  agentPrompt?: string
  auditPrompt?: string
  reflectionEnabled: boolean
}
