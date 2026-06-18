import type { AuditReport } from '../shared/types'
import { parseAuditReport } from './audit/audit-protocol'

export interface ApiModelConfig {
  baseURL: string
  apiKey: string
  model: string
}

function buildMessages(
  question: string,
  conversationHistory?: Array<{ role: string; content: string }>
): Array<{ role: string; content: string }> {
  const messages: Array<{ role: string; content: string }> = []
  if (conversationHistory) {
    for (const m of conversationHistory) {
      messages.push({
        role: m.role,
        content: m.content,
      })
    }
  }
  messages.push({ role: 'user', content: question })
  return messages
}

async function chatComplete(
  config: ApiModelConfig,
  messages: Array<{ role: string; content: string }>
): Promise<string> {
  const url = `${config.baseURL.replace(/\/+$/, '')}/chat/completions`
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      messages,
      stream: false,
    }),
  })
  if (!response.ok) {
    const errBody = await response.text().catch(() => 'unknown error')
    throw new Error(`API error ${response.status}: ${errBody}`)
  }
  const data = await response.json()
  return data.choices?.[0]?.message?.content ?? ''
}

export interface ExecutorAskResult {
  content: string
}

export interface ExecutorProvider {
  id: string
  ask(question: string, conversationHistory?: Array<{ role: string; content: string }>): Promise<ExecutorAskResult>
}

export interface AuditorProvider {
  id: string
  audit(prompt: string): Promise<AuditReport>
}

export function createApiExecutor(config: ApiModelConfig, id: string): ExecutorProvider {
  return {
    id,
    async ask(question, conversationHistory) {
      const messages = buildMessages(question, conversationHistory)
      const content = await chatComplete(config, messages)
      return { content }
    },
  }
}

export function createApiAuditor(config: ApiModelConfig, id: string): AuditorProvider {
  return {
    id,
    async audit(prompt) {
      const messages = [{ role: 'user', content: prompt }]
      const content = await chatComplete(config, messages)
      return parseAuditReport(content)
    },
  }
}
