import express from 'express'
import http from 'http'
import path from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'
import { WebSocketServer, WebSocket } from 'ws'
import type { ServerMessage, ClientMessage, ModelConfig } from '../shared/types'
import { createSessionManager, SessionManager } from './session/session-manager'
import { runCycle } from './cycle/cycle-orchestrator'
import { DEFAULT_AUDIT_PROMPT_TEMPLATE } from './audit/audit-protocol'
import { createTemplateManager, TemplateManager } from './template/template-manager'
import { createPromptManager, PromptManager } from './prompt/prompt-manager'
import {
  createApiExecutor, createApiAuditor,
  type ExecutorProvider, type AuditorProvider, type ApiModelConfig,
} from './api-provider'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

export interface ServerConfig {
  port: number
  modelsPath?: string
  sessionManager?: SessionManager
  templateManager?: TemplateManager
  templatesPath?: string
  executorOverride?: ExecutorProvider
  auditorOverride?: AuditorProvider
}

export interface ChatAgentServer {
  address: () => { port: number } | null
  close: () => void
}

const DEFAULT_MODELS = path.resolve(__dirname, '../../models.json')
const DEFAULT_TEMPLATES = path.resolve(__dirname, '../../templates.json')
const DEFAULT_PROMPTS = path.resolve(__dirname, '../../prompts.json')
const DEFAULT_TRANSLATE_CONFIG = path.resolve(__dirname, '../../translate-config.json')

interface StoredModels {
  models: ModelConfig[]
}

function loadModels(filePath: string): ModelConfig[] {
  if (!fs.existsSync(filePath)) {
    console.warn(`[Server] Models config not found at ${filePath}, using empty list`)
    return []
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf-8')
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return parsed
    if (parsed.models && Array.isArray(parsed.models)) return parsed.models
    console.warn('[Server] Invalid models config format, expected array or {models: [...]}')
    return []
  } catch (err) {
    console.error('[Server] Failed to load models config:', err)
    return []
  }
}

const API_KEY_MASK = '********'

function maskApiKeys(models: ModelConfig[]): ModelConfig[] {
  return models.map(m => ({ ...m, apiKey: API_KEY_MASK }))
}

function restoreApiKeys(incoming: ModelConfig[], current: ModelConfig[]): ModelConfig[] {
  return incoming.map(m => {
    if (m.apiKey === API_KEY_MASK) {
      const existing = current.find(c => c.id === m.id)
      return { ...m, apiKey: existing ? existing.apiKey : m.apiKey }
    }
    return m
  })
}

function buildProviderConfig(modelId: string, modelName: string | undefined, models: ModelConfig[]): { config: ApiModelConfig; resolvedName: string } | null {
  const m = models.find(m => m.id === modelId)
  if (!m) return null
  const resolvedName = modelName || m.model
  return {
    config: { baseURL: m.baseURL, apiKey: m.apiKey, model: resolvedName },
    resolvedName,
  }
}

export function createServer(config: ServerConfig): ChatAgentServer {
  const app = express()
  app.use(express.json({ limit: '50mb' }))

  // Translate proxy endpoint
  app.post('/api/translate', async (req, res) => {
    const { baseURL, apiKey, model, messages } = req.body
    if (!baseURL || !apiKey || !model || !messages) {
      return res.status(400).json({ error: 'Missing required fields: baseURL, apiKey, model, messages' })
    }
    try {
      const upstreamUrl = `${baseURL.replace(/\/+$/, '')}/chat/completions`
      const response = await fetch(upstreamUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model, messages, stream: false }),
      })
      const data = await response.json()
      res.status(response.status).json(data)
    } catch (err: any) {
      res.status(502).json({ error: err.message || 'Upstream request failed' })
    }
  })

  app.get('/api/translate-config', (_req, res) => {
    try {
      const raw = fs.readFileSync(DEFAULT_TRANSLATE_CONFIG, 'utf-8')
      res.json(JSON.parse(raw))
    } catch {
      res.json({ baseURL: 'https://api.openai.com/v1', apiKey: '', model: 'gpt-4o' })
    }
  })

  const httpServer = http.createServer(app)
  const wss = new WebSocketServer({ server: httpServer })
  const sessionManager = config.sessionManager ?? createSessionManager()
  const templateManager = config.templateManager ?? createTemplateManager({
    storagePath: config.templatesPath ?? DEFAULT_TEMPLATES,
  })
  const promptManager = createPromptManager({
    storagePath: DEFAULT_PROMPTS,
  })

  let globalMaxCycles = 2
  let globalExecutorModel = ''
  let globalAuditorModel = ''
  let globalExecutorModelName = ''
  let globalAuditorModelName = ''
  let globalAuditPromptTemplate = DEFAULT_AUDIT_PROMPT_TEMPLATE

  const modelsFilePath = config.modelsPath ?? DEFAULT_MODELS
  let modelsConfig: ModelConfig[] = loadModels(modelsFilePath)

  function buildProvider(role: 'executor' | 'auditor', modelId: string, modelName?: string): ExecutorProvider | AuditorProvider | null {
    if (role === 'executor' && config.executorOverride) return config.executorOverride
    if (role === 'auditor' && config.auditorOverride) return config.auditorOverride
    const resolved = buildProviderConfig(modelId, modelName, modelsConfig)
    if (!resolved) return null
    if (role === 'executor') {
      return createApiExecutor(resolved.config, modelId)
    }
    return createApiAuditor(resolved.config, modelId)
  }

  wss.on('connection', (ws: WebSocket) => {
    console.log('[Server] WebSocket connection established')
    ws.send(JSON.stringify({
      type: 'config:updated',
      maxCycles: globalMaxCycles,
      executorModel: globalExecutorModel,
      auditorModel: globalAuditorModel,
      executorModelName: globalExecutorModelName,
      auditorModelName: globalAuditorModelName,
      auditPromptTemplate: globalAuditPromptTemplate,
      models: maskApiKeys(modelsConfig),
    } satisfies ServerMessage))
    ws.send(JSON.stringify({
      type: 'template:list',
      templates: templateManager.list(),
    } satisfies ServerMessage))
    ws.send(JSON.stringify({
      type: 'prompt:list',
      prompts: promptManager.list(),
    } satisfies ServerMessage))

    ws.on('message', async (raw: Buffer) => {
      try {
        const msg: ClientMessage = JSON.parse(raw.toString())
        console.log('[Server] Received message:', msg.type)

        if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' } satisfies ServerMessage))
          return
        }

        if (msg.type === 'session:list') {
          if (sessionManager.listSessions().length === 0) {
            sessionManager.createSession()
          }
          const sessions = sessionManager.listSessions().map(s => ({
            id: s.id,
            createdAt: s.createdAt,
          }))
          ws.send(JSON.stringify({ type: 'session:list', sessions } satisfies ServerMessage))
          return
        }

        if (msg.type === 'session:create') {
          let agentPrompt = msg.agentPrompt
          let auditPrompt = msg.auditPrompt
          if (msg.templateId) {
            const tpl = templateManager.get(msg.templateId)
            if (tpl) {
              if (agentPrompt === undefined) agentPrompt = tpl.agentPrompt
              if (auditPrompt === undefined) auditPrompt = tpl.auditPrompt
            }
          }
          const session = sessionManager.createSession({
            agentPrompt,
            auditPrompt,
            reflectionEnabled: msg.reflectionEnabled,
          })
          ws.send(JSON.stringify({
            type: 'session:created',
            sessionId: session.id,
          } satisfies ServerMessage))
          return
        }

        if (msg.type === 'config:update') {
          if (typeof msg.maxCycles === 'number') globalMaxCycles = msg.maxCycles
          if (typeof msg.executorModel === 'string') globalExecutorModel = msg.executorModel
          if (typeof msg.auditorModel === 'string') globalAuditorModel = msg.auditorModel
          if (typeof msg.executorModelName === 'string') globalExecutorModelName = msg.executorModelName.trim()
          if (typeof msg.auditorModelName === 'string') globalAuditorModelName = msg.auditorModelName.trim()
          if (typeof msg.auditPromptTemplate === 'string' && msg.auditPromptTemplate.trim()) {
            globalAuditPromptTemplate = msg.auditPromptTemplate
          }
          ws.send(JSON.stringify({
            type: 'config:updated',
            maxCycles: globalMaxCycles,
            executorModel: globalExecutorModel,
            auditorModel: globalAuditorModel,
            executorModelName: globalExecutorModelName,
            auditorModelName: globalAuditorModelName,
            auditPromptTemplate: globalAuditPromptTemplate,
            models: maskApiKeys(modelsConfig),
          } satisfies ServerMessage))
          return
        }

        if (msg.type === 'config:save-models') {
          const newModels: ModelConfig[] = restoreApiKeys(msg.models, modelsConfig)
          try {
            fs.writeFileSync(modelsFilePath, JSON.stringify(newModels, null, 2))
            modelsConfig = newModels
            wss.clients.forEach(client => {
              if (client.readyState === WebSocket.OPEN) {
                client.send(JSON.stringify({
                  type: 'config:saved-models',
                  models: maskApiKeys(modelsConfig),
                } satisfies ServerMessage))
              }
            })
          } catch (err) {
            console.error('[Server] Failed to save models:', err)
            ws.send(JSON.stringify({ type: 'error', message: 'Failed to save models' } satisfies ServerMessage))
          }
          return
        }

        if (msg.type === 'session:close') {
          sessionManager.closeSession(msg.sessionId)
          ws.send(JSON.stringify({
            type: 'session:closed',
            sessionId: msg.sessionId,
          } satisfies ServerMessage))
          return
        }

        // --- Template CRUD ---
        if (msg.type === 'template:list') {
          ws.send(JSON.stringify({
            type: 'template:list',
            templates: templateManager.list(),
          } satisfies ServerMessage))
          return
        }

        if (msg.type === 'template:create') {
          const tpl = templateManager.create({
            name: msg.name,
            agentPrompt: msg.agentPrompt,
            auditPrompt: msg.auditPrompt,
            persist: msg.persist,
          })
          ws.send(JSON.stringify({
            type: 'template:created',
            template: tpl,
          } satisfies ServerMessage))
          return
        }

        if (msg.type === 'template:update') {
          const tpl = templateManager.update(msg.id, {
            name: msg.name,
            agentPrompt: msg.agentPrompt,
            auditPrompt: msg.auditPrompt,
          })
          if (tpl) {
            ws.send(JSON.stringify({
              type: 'template:updated',
              template: tpl,
            } satisfies ServerMessage))
          }
          return
        }

        if (msg.type === 'template:delete') {
          const deleted = templateManager.delete(msg.id)
          if (deleted) {
            ws.send(JSON.stringify({
              type: 'template:deleted',
              id: msg.id,
            } satisfies ServerMessage))
          }
          return
        }

        // --- Prompt CRUD ---
        if (msg.type === 'prompt:list') {
          ws.send(JSON.stringify({
            type: 'prompt:list',
            prompts: promptManager.list(),
          } satisfies ServerMessage))
          return
        }

        if (msg.type === 'prompt:create') {
          const p = promptManager.create({
            name: msg.name,
            content: msg.content,
          })
          ws.send(JSON.stringify({
            type: 'prompt:created',
            prompt: p,
          } satisfies ServerMessage))
          return
        }

        if (msg.type === 'prompt:update') {
          const p = promptManager.update(msg.id, {
            name: msg.name,
            content: msg.content,
          })
          if (p) {
            ws.send(JSON.stringify({
              type: 'prompt:updated',
              prompt: p,
            } satisfies ServerMessage))
          }
          return
        }

        if (msg.type === 'prompt:delete') {
          const deleted = promptManager.delete(msg.id)
          if (deleted) {
            ws.send(JSON.stringify({
              type: 'prompt:deleted',
              id: msg.id,
            } satisfies ServerMessage))
          }
          return
        }

        if (msg.type === 'chat:message') {
          console.log(`[Server] Processing chat message for session ${msg.sessionId}`)
          let session = sessionManager.getSession(msg.sessionId)
          if (!session) {
            if (msg.restore) {
              console.log(`[Server] Session ${msg.sessionId} not found, hydrating from client payload`)
              const restoreMessages = msg.restore.history?.map(h => ({
                role: h.role as 'user' | 'assistant' | 'system',
                content: h.content,
              }))
              session = sessionManager.hydrateSession({
                id: msg.sessionId,
                agentPrompt: msg.restore.agentPrompt,
                auditPrompt: msg.restore.auditPrompt,
                reflectionEnabled: msg.restore.reflectionEnabled,
                messages: restoreMessages,
              })
            } else {
              console.log(`[Server] Session ${msg.sessionId} not found, creating new session`)
              session = sessionManager.createSession()
            }
          }

          sessionManager.appendMessage(session.id, {
            role: 'user',
            content: msg.content,
          })

          const conversationHistory = session.messages.slice(0, -1).map(m => ({
            role: m.role,
            content: m.content,
          }))

          try {
            const execModel = msg.restore?.executorModel ?? globalExecutorModel
            const auditModel = msg.restore?.auditorModel ?? globalAuditorModel
            const execModelName = msg.restore?.executorModelName ?? globalExecutorModelName
            const auditModelName = msg.restore?.auditorModelName ?? globalAuditorModelName

            const reflectionEnabled = msg.reflectionEnabled ?? session.reflectionEnabled

            const executor = buildProvider('executor', execModel, execModelName || undefined) as ExecutorProvider | null
            const auditor = reflectionEnabled
              ? (buildProvider('auditor', auditModel, auditModelName || undefined) as AuditorProvider | null)
              : null

            if (!executor) {
              ws.send(JSON.stringify({
                type: 'error',
                message: `执行模型未配置或未在 models.json 中找到：${execModel || '(未选择)'}`,
              } satisfies ServerMessage))
              return
            }

            if (reflectionEnabled && !auditor) {
              ws.send(JSON.stringify({
                type: 'error',
                message: `反思模式已开启但审核模型未配置：${auditModel || '(未选择)'}`,
              } satisfies ServerMessage))
              return
            }

            const auditPrompt = session.auditPrompt || globalAuditPromptTemplate

            for await (const event of runCycle({
              question: msg.content,
              executor,
              auditor,
              auditPrompt,
              reflectionEnabled,
              maxCycles: globalMaxCycles,
              conversationHistory,
            })) {
              ws.send(JSON.stringify({ ...event, sessionId: session.id }))

              if (event.type === 'cycle:complete') {
                sessionManager.appendMessage(session.id, {
                  role: 'assistant',
                  content: event.finalAnswer,
                })
              }
            }
          } catch (err) {
            ws.send(JSON.stringify({
              type: 'error',
              message: err instanceof Error ? err.message : 'Cycle failed',
            } satisfies ServerMessage))
          }
          return
        }
      } catch (err) {
        ws.send(JSON.stringify({
          type: 'error',
          message: 'Invalid message',
        } satisfies ServerMessage))
      }
    })
  })

  httpServer.listen(config.port === 0 ? 0 : config.port)

  return {
    address: () => {
      const addr = httpServer.address()
      if (!addr || typeof addr === 'string') return null
      return { port: addr.port }
    },
    close: () => {
      wss.close()
      httpServer.close()
    },
  }
}
