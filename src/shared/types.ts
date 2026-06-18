export interface PingMessage {
  type: 'ping'
}

export interface PongMessage {
  type: 'pong'
}

export interface ModelConfig {
  id: string
  name: string
  baseURL: string
  apiKey: string
  model: string
}

export interface SessionRestorePayload {
  executorModel?: string
  auditorModel?: string
  executorModelName?: string
  auditorModelName?: string
  history?: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>
  agentPrompt?: string
  auditPrompt?: string
  reflectionEnabled?: boolean
}

export interface ChatMessage {
  type: 'chat:message'
  sessionId: string
  content: string
  reflectionEnabled?: boolean
  restore?: SessionRestorePayload
}

export interface ChatResponse {
  type: 'chat:response'
  sessionId: string
  content: string
}

export interface SessionCreate {
  type: 'session:create'
  templateId?: string
  agentPrompt?: string
  auditPrompt?: string
  reflectionEnabled?: boolean
}

export interface SessionCreated {
  type: 'session:created'
  sessionId: string
}

export interface SessionList {
  type: 'session:list'
  sessions: Array<{ id: string; createdAt: number }>
}

export interface SessionClose {
  type: 'session:close'
  sessionId: string
}

export interface SessionClosed {
  type: 'session:closed'
  sessionId: string
}

export interface AuditIssue {
  severity: 'high' | 'medium' | 'low'
  description: string
  suggestion: string
}

export interface AuditReport {
  issues: AuditIssue[]
  overall_score: number
  verdict: 'pass' | 'needs_improvement'
}

export interface ConfigUpdate {
  type: 'config:update'
  maxCycles?: number
  executorModel?: string
  auditorModel?: string
  executorModelName?: string
  auditorModelName?: string
  auditPromptTemplate?: string
}

export interface ConfigUpdated {
  type: 'config:updated'
  maxCycles: number
  executorModel: string
  auditorModel: string
  executorModelName: string
  auditorModelName: string
  auditPromptTemplate: string
  models: ModelConfig[]
}

// --- Template-related types ---

export interface ChatTemplate {
  id: string
  name: string
  agentPrompt: string
  auditPrompt: string
  builtIn: boolean
}

export interface TemplateCreate {
  type: 'template:create'
  name: string
  agentPrompt: string
  auditPrompt: string
  persist?: boolean
}

export interface TemplateUpdate {
  type: 'template:update'
  id: string
  name?: string
  agentPrompt?: string
  auditPrompt?: string
}

export interface TemplateDelete {
  type: 'template:delete'
  id: string
}

export interface TemplateList {
  type: 'template:list'
}

export interface TemplateListResp {
  type: 'template:list'
  templates: ChatTemplate[]
}

export interface TemplateCreated {
  type: 'template:created'
  template: ChatTemplate
}

export interface TemplateUpdated {
  type: 'template:updated'
  template: ChatTemplate
}

export interface TemplateDeleted {
  type: 'template:deleted'
  id: string
}

// --- Prompt-related types ---

export interface PromptItem {
  id: string
  name: string
  content: string
  createdAt: number
  updatedAt: number
}

export interface PromptList {
  type: 'prompt:list'
}

export interface PromptListResp {
  type: 'prompt:list'
  prompts: PromptItem[]
}

export interface PromptCreate {
  type: 'prompt:create'
  name: string
  content: string
}

export interface PromptCreated {
  type: 'prompt:created'
  prompt: PromptItem
}

export interface PromptUpdate {
  type: 'prompt:update'
  id: string
  name?: string
  content?: string
}

export interface PromptUpdated {
  type: 'prompt:updated'
  prompt: PromptItem
}

export interface PromptDelete {
  type: 'prompt:delete'
  id: string
}

export interface PromptDeleted {
  type: 'prompt:deleted'
  id: string
}

// --- Model management types ---

export interface ConfigSaveModels {
  type: 'config:save-models'
  models: ModelConfig[]
}

export interface ConfigSavedModels {
  type: 'config:saved-models'
  models: ModelConfig[]
}

// --- Combined types ---

export type ClientMessage =
  | PingMessage
  | ChatMessage
  | SessionClose
  | SessionCreate
  | ConfigUpdate
  | ConfigSaveModels
  | TemplateCreate
  | TemplateUpdate
  | TemplateDelete
  | TemplateList
  | PromptList
  | PromptCreate
  | PromptUpdate
  | PromptDelete
  | { type: 'session:list' }

export type CycleProgressEvent =
  | { type: 'cycle:start'; totalCycles: number }
  | { type: 'executor:generating'; round: number; step: 'initial' | 'reflection' }
  | { type: 'executor:streaming'; round: number; step: 'initial' | 'reflection' }
  | { type: 'executor:response'; round: number; step: 'initial' | 'reflection'; content: string }
  | { type: 'executor:complete'; round: number; step: 'initial' | 'reflection'; content: string }
  | { type: 'audit:sending'; round: number }
  | { type: 'audit:auditing'; round: number }
  | { type: 'audit:report'; round: number; report: AuditReport }
  | { type: 'reflection:generating'; round: number }
  | { type: 'reflection:streaming'; round: number }
  | { type: 'reflection:complete'; round: number; content: string }
  | { type: 'cycle:complete'; sessionId: string; finalAnswer: string; rounds: any[] }
  | { type: 'cycle:error'; sessionId: string; message: string }

export type ServerMessage =
  | PongMessage
  | ChatResponse
  | SessionCreated
  | SessionList
  | SessionClosed
  | CycleProgressEvent
  | ConfigUpdated
  | ConfigSavedModels
  | TemplateListResp
  | TemplateCreated
  | TemplateUpdated
  | TemplateDeleted
  | PromptListResp
  | PromptCreated
  | PromptUpdated
  | PromptDeleted
  | { type: 'error'; message: string }
