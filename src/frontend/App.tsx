import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useWebSocket } from './useWebSocket'
import Sidebar from './Sidebar'
import ChatWindow from './ChatWindow'
import SettingsPanel from './SettingsPanel'
import NewDialogModal from './NewDialogModal'
import ProgressIndicator from './ProgressIndicator'
import TranslationTab from './TranslationTab'
import PromptTools from './PromptTools'
import { useI18n, type Locale } from './i18n'
import type { ServerMessage, AuditReport, ModelConfig, ChatTemplate, PromptItem } from '../shared/types'

const STORAGE_KEY = 'chat-agent-sessions'
const CONFIG_STORAGE_KEY = 'chat-agent-config'

interface RoundDetail {
  round: number
  auditReport: AuditReport
  preAuditContent: string
  reflectionContent: string
}

interface StoredMessage {
  role: 'user' | 'assistant'
  content: string
  rounds?: RoundDetail[]
}

interface StoredSession {
  id: string
  createdAt: number
  messages: StoredMessage[]
  name?: string
  pinned?: boolean
  agentPrompt?: string
  auditPrompt?: string
  reflectionEnabled?: boolean
  executorModel?: string
  auditorModel?: string
  executorModelName?: string
  auditorModelName?: string
}

interface StoredConfig {
  executorModel?: string
  auditorModel?: string
  executorModelName?: string
  auditorModelName?: string
  maxCycles?: number
}

function mergeAuditReports(
  current: Array<{ round: number; report: AuditReport }>,
  incoming: Array<{ round: number; report: AuditReport }>
): Array<{ round: number; report: AuditReport }> {
  const byRound = new Map<number, { round: number; report: AuditReport }>()
  for (const item of current) byRound.set(item.round, item)
  for (const item of incoming) byRound.set(item.round, item)
  return [...byRound.values()].sort((a, b) => a.round - b.round)
}

interface AppProps {
  wsUrl?: string
}

type CyclePhase = 'idle' | 'executor:generating' | 'executor:streaming' | 'executor:complete' | 'audit:sending' | 'audit:auditing' | 'audit:complete' | 'reflection:generating' | 'reflection:streaming' | 'reflection:complete'

type ConnectionStatus = 'connected' | 'connecting' | 'disconnected'

function loadSessionsFromStorage(): StoredSession[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY)
    if (!data) return []
    const parsed = JSON.parse(data)
    if (!Array.isArray(parsed)) return []
    // Migrate legacy role label 'kimi' (pre-rename) → 'assistant'
    return parsed.map((s: any) => ({
      ...s,
      messages: Array.isArray(s.messages)
        ? s.messages.map((m: any) =>
            m && m.role === 'kimi' ? { ...m, role: 'assistant' } : m
          )
        : [],
    }))
  } catch {
    return []
  }
}

function saveSessionsToStorage(sessions: StoredSession[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions))
  } catch (err) {
    console.error('Failed to save sessions:', err)
  }
}

function useSessionsWithStorage(initial: StoredSession[]): [StoredSession[], React.Dispatch<React.SetStateAction<StoredSession[]>>, React.MutableRefObject<StoredSession[]>] {
  const [sessions, rawSetSessions] = useState(initial)
  const sessionsRef = useRef(sessions)

  const setSessions = useCallback((updater: React.SetStateAction<StoredSession[]>) => {
    rawSetSessions(prev => {
      const next = typeof updater === 'function' ? (updater as (prev: StoredSession[]) => StoredSession[])(prev) : updater
      sessionsRef.current = next
      saveSessionsToStorage(next)
      return next
    })
  }, [])

  return [sessions, setSessions, sessionsRef]
}

function loadConfigFromStorage(): StoredConfig {
  try {
    const data = localStorage.getItem(CONFIG_STORAGE_KEY)
    if (!data) return {}
    const parsed = JSON.parse(data)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function saveConfigToStorage(config: StoredConfig) {
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config))
  } catch (err) {
    console.error('Failed to save config:', err)
  }
}

export default function App({ wsUrl }: AppProps) {
  const url = wsUrl || `ws://localhost:${window.location.port === '5173' ? '3001' : window.location.port}`
  const { t, locale, setLocale } = useI18n()

  const [sessions, setSessions, sessionsRef] = useSessionsWithStorage(loadSessionsFromStorage())
  const [activeId, setActiveId] = useState<string | null>(null)
  const [cyclePhaseMap, setCyclePhaseMap] = useState<Record<string, CyclePhase>>({})
  const [currentRoundMap, setCurrentRoundMap] = useState<Record<string, number>>({})
  const [totalCycles, setTotalCycles] = useState(2)
  const [maxCycles, setMaxCycles] = useState(2)
  const savedConfig = loadConfigFromStorage()
  const [executorModel, setExecutorModel] = useState<string>(savedConfig.executorModel ?? '')
  const [auditorModel, setAuditorModel] = useState<string>(savedConfig.auditorModel ?? '')
  const [executorModelName, setExecutorModelName] = useState<string>(savedConfig.executorModelName ?? '')
  const [auditorModelName, setAuditorModelName] = useState<string>(savedConfig.auditorModelName ?? '')
  const [showSettings, setShowSettings] = useState(false)
  const [models, setModels] = useState<ModelConfig[]>([])
  const [pendingAuditReportsMap, setPendingAuditReportsMap] = useState<Record<string, Array<{ round: number; report: AuditReport }>>>({})
  const pendingAuditReportsMapRef = useRef<Record<string, Array<{ round: number; report: AuditReport }>>>({})
  const [pendingAssistantResponseMap, setPendingAssistantResponseMap] = useState<Record<string, string>>({})
  const pendingAssistantResponseMapRef = useRef<Record<string, string>>({})
  const [globalError, setGlobalError] = useState<string | null>(null)
  const globalErrorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!globalError) return
    if (globalErrorTimerRef.current) clearTimeout(globalErrorTimerRef.current)
    globalErrorTimerRef.current = setTimeout(() => setGlobalError(null), 6000)
    return () => {
      if (globalErrorTimerRef.current) clearTimeout(globalErrorTimerRef.current)
    }
  }, [globalError])

  // App mode
  const [mode, setMode] = useState<'chat' | 'translate' | 'prompts'>('chat')
  const [toolbarExpanded, setToolbarExpanded] = useState(true)
  const [historyCollapsed, setHistoryCollapsed] = useState(false)

  useEffect(() => {
    const BREAKPOINT = 1100
    const onResize = () => {
      if (window.innerWidth < BREAKPOINT) {
        setToolbarExpanded(false)
        setHistoryCollapsed(true)
      } else {
        setToolbarExpanded(true)
        setHistoryCollapsed(false)
      }
    }
    onResize()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // Template state
  const [templates, setTemplates] = useState<ChatTemplate[]>([])
  // Prompt state
  const [prompts, setPrompts] = useState<PromptItem[]>([])
  const [showNewDialog, setShowNewDialog] = useState(false)

  function setPhaseFor(sessionId: string, phase: CyclePhase) {
    setCyclePhaseMap((prev) => (prev[sessionId] === phase ? prev : { ...prev, [sessionId]: phase }))
  }
  function setRoundFor(sessionId: string, round: number) {
    setCurrentRoundMap((prev) => (prev[sessionId] === round ? prev : { ...prev, [sessionId]: round }))
  }

  const activeIdRef = useRef(activeId)
  const pendingCreateOptsRef = useRef<{
    agentPrompt?: string
    auditPrompt?: string
    reflectionEnabled: boolean
    executorModel?: string
    auditorModel?: string
  } | null>(null)

  function handleServerMessage(msg: ServerMessage): void {
    if (msg.type === 'config:updated') {
      setMaxCycles(msg.maxCycles)
      setExecutorModel(msg.executorModel)
      setAuditorModel(msg.auditorModel)
      setExecutorModelName(msg.executorModelName || '')
      setAuditorModelName(msg.auditorModelName || '')
      if (msg.models) {
        setModels(msg.models)
      }
    }

    if (msg.type === 'template:list') {
      setTemplates(msg.templates)
    }

    if (msg.type === 'template:created') {
      setTemplates(prev => [...prev.filter(t => t.id !== msg.template.id), msg.template])
    }

    if (msg.type === 'template:updated') {
      setTemplates(prev => prev.map(t => t.id === msg.template.id ? msg.template : t))
    }

    if (msg.type === 'template:deleted') {
      setTemplates(prev => prev.filter(t => t.id !== msg.id))
    }

    if (msg.type === 'config:saved-models') {
      setModels(msg.models)
    }

    if (msg.type === 'prompt:list') {
      setPrompts(msg.prompts)
    }

    if (msg.type === 'prompt:created') {
      setPrompts(prev => [...prev.filter(p => p.id !== msg.prompt.id), msg.prompt])
    }

    if (msg.type === 'prompt:updated') {
      setPrompts(prev => prev.map(p => p.id === msg.prompt.id ? msg.prompt : p))
    }

    if (msg.type === 'prompt:deleted') {
      setPrompts(prev => prev.filter(p => p.id !== msg.id))
    }

    if (msg.type === 'session:list') {
      const localSessions = loadSessionsFromStorage()
      const serverSessions: any[] = msg.sessions || []
      const existingIds = new Set(localSessions.map(s => s.id))
      const newSessions = serverSessions
        .filter(s => !existingIds.has(s.id))
        .map((s: any) => ({
          id: s.id,
          createdAt: s.createdAt,
          messages: [],
          pinned: false,
        }))
      const mergedSessions = [...localSessions, ...newSessions]
      setSessions(mergedSessions)
      if (mergedSessions.length > 0 && !activeIdRef.current) {
        const sorted = [...mergedSessions].sort((a, b) => {
          if (a.pinned && !b.pinned) return -1
          if (!a.pinned && b.pinned) return 1
          return b.createdAt - a.createdAt
        })
        const target = sorted.find(s => !s.pinned) ?? sorted[0]
        setActiveId(target.id)
      }
    }

    if (msg.type === 'session:created') {
      const pending = pendingCreateOptsRef.current
      pendingCreateOptsRef.current = null
      setSessions((prev) => {
        if (prev.some(s => s.id === msg.sessionId)) return prev
        return [...prev, {
          id: msg.sessionId,
          createdAt: Date.now(),
          messages: [],
          agentPrompt: pending?.agentPrompt,
          auditPrompt: pending?.auditPrompt,
          reflectionEnabled: pending?.reflectionEnabled,
          executorModel: pending?.executorModel,
          auditorModel: pending?.auditorModel,
        }]
      })
      setActiveId(msg.sessionId)
    }

    if (msg.type === 'session:closed') {
      setSessions((prev) => prev.filter((s) => s.id !== msg.sessionId))
      setActiveId((prev) => {
        if (prev !== msg.sessionId) return prev
        const remaining = sessionsRef.current.filter((s) => s.id !== msg.sessionId)
        if (remaining.length === 0) return null
        const sorted = [...remaining].sort((a, b) => {
          if (a.pinned && !b.pinned) return -1
          if (!a.pinned && b.pinned) return 1
          return b.createdAt - a.createdAt
        })
        const target = sorted.find(s => !s.pinned) ?? sorted[0]
        return target.id
      })
    }

    if (msg.type === 'cycle:start') {
      const sid = (msg as any).sessionId
      if (!sid) return
      setPhaseFor(sid, 'executor:generating')
      setRoundFor(sid, 0)
      setTotalCycles(msg.totalCycles)
      pendingAuditReportsMapRef.current = { ...pendingAuditReportsMapRef.current, [sid]: [] }
      setPendingAuditReportsMap({ ...pendingAuditReportsMapRef.current })
      pendingAssistantResponseMapRef.current = { ...pendingAssistantResponseMapRef.current, [sid]: '' }
      setPendingAssistantResponseMap({ ...pendingAssistantResponseMapRef.current })
    }

    if (msg.type === 'executor:generating') {
      const sid = (msg as any).sessionId
      if (!sid) return
      setPhaseFor(sid, 'executor:generating')
      setRoundFor(sid, msg.round)
    }
    if (msg.type === 'executor:streaming') {
      const sid = (msg as any).sessionId
      if (!sid) return
      setPhaseFor(sid, 'executor:streaming')
      setRoundFor(sid, msg.round)
    }
    if (msg.type === 'executor:response') {
      const sid = (msg as any).sessionId
      if (!sid) return
      pendingAssistantResponseMapRef.current = { ...pendingAssistantResponseMapRef.current, [sid]: msg.content }
      setPendingAssistantResponseMap({ ...pendingAssistantResponseMapRef.current })
    }
    if (msg.type === 'executor:complete') {
      const sid = (msg as any).sessionId
      if (!sid) return
      setPhaseFor(sid, 'executor:complete')
      pendingAssistantResponseMapRef.current = { ...pendingAssistantResponseMapRef.current, [sid]: msg.content }
      setPendingAssistantResponseMap({ ...pendingAssistantResponseMapRef.current })
    }
    if (msg.type === 'audit:sending') {
      const sid = (msg as any).sessionId
      if (!sid) return
      setPhaseFor(sid, 'audit:sending')
      setRoundFor(sid, msg.round)
    }
    if (msg.type === 'audit:auditing') {
      const sid = (msg as any).sessionId
      if (!sid) return
      setPhaseFor(sid, 'audit:auditing')
      setRoundFor(sid, msg.round)
    }

    if (msg.type === 'audit:report') {
      const sid = (msg as any).sessionId
      if (!sid) return
      setPhaseFor(sid, 'audit:complete')
      const existing = pendingAuditReportsMapRef.current[sid] || []
      const merged = mergeAuditReports(existing, [{ round: msg.round, report: msg.report }])
      pendingAuditReportsMapRef.current = { ...pendingAuditReportsMapRef.current, [sid]: merged }
      setPendingAuditReportsMap({ ...pendingAuditReportsMapRef.current })
    }

    if (msg.type === 'reflection:generating') {
      const sid = (msg as any).sessionId
      if (!sid) return
      setPhaseFor(sid, 'reflection:generating')
      setRoundFor(sid, msg.round)
    }
    if (msg.type === 'reflection:streaming') {
      const sid = (msg as any).sessionId
      if (!sid) return
      setPhaseFor(sid, 'reflection:streaming')
      setRoundFor(sid, msg.round)
    }
    if (msg.type === 'reflection:complete') {
      const sid = (msg as any).sessionId
      if (!sid) return
      setPhaseFor(sid, 'reflection:complete')
      pendingAssistantResponseMapRef.current = { ...pendingAssistantResponseMapRef.current, [sid]: msg.content }
      setPendingAssistantResponseMap({ ...pendingAssistantResponseMapRef.current })
    }

    if (msg.type === 'cycle:complete') {
      const sessionId = msg.sessionId
      setPhaseFor(sessionId, 'idle')
      const completedRounds: RoundDetail[] = (msg.rounds || [])
        .map((round: any, index: number) => ({
          round: index + 1,
          auditReport: round.auditReport,
          preAuditContent: round.preAuditContent || '',
          reflectionContent: round.reflectionContent || '',
        }))
        .filter((r: any) => r.auditReport)

      setSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                messages: [
                  ...s.messages,
                  {
                    role: 'assistant' as const,
                    content: msg.finalAnswer,
                    rounds: completedRounds,
                  },
                ],
              }
            : s
        )
      )
      const { [sessionId]: _r1, ...restReports } = pendingAuditReportsMapRef.current
      pendingAuditReportsMapRef.current = restReports
      setPendingAuditReportsMap({ ...restReports })
      const { [sessionId]: _r2, ...restAssistant } = pendingAssistantResponseMapRef.current
      pendingAssistantResponseMapRef.current = restAssistant
      setPendingAssistantResponseMap({ ...restAssistant })
    }

    if (msg.type === 'cycle:error') {
      const sessionId = msg.sessionId
      setPhaseFor(sessionId, 'idle')
      const pending = pendingAssistantResponseMapRef.current[sessionId]
      if (pending) {
        setSessions((prev) =>
          prev.map((s) =>
            s.id === sessionId
              ? {
                  ...s,
                  messages: [
                    ...s.messages,
                    { role: 'assistant', content: pending, rounds: [] },
                  ],
                }
              : s
          )
        )
        const { [sessionId]: _r, ...rest } = pendingAssistantResponseMapRef.current
        pendingAssistantResponseMapRef.current = rest
        setPendingAssistantResponseMap({ ...rest })
      }
    }

    if (msg.type === 'error') {
      const message = msg.message || '请求失败'
      console.error('[Server error]', message)
      const targetId = activeIdRef.current
      if (targetId) {
        setPhaseFor(targetId, 'idle')
      }
      setGlobalError(message)
    }
  }

  const { status, send } = useWebSocket(url, { onMessage: handleServerMessage })

  useEffect(() => {
    saveConfigToStorage({
      executorModel,
      auditorModel,
      executorModelName,
      auditorModelName,
      maxCycles,
    })
  }, [executorModel, auditorModel, executorModelName, auditorModelName, maxCycles])

  useEffect(() => {
    activeIdRef.current = activeId
  }, [activeId])

  useEffect(() => {
    const handler = () => {
      saveSessionsToStorage(sessionsRef.current)
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [])

  useEffect(() => {
    if (status === 'connected') {
      send({ type: 'session:list' })
      send({
        type: 'config:update',
        maxCycles,
        executorModel,
        auditorModel,
        executorModelName,
        auditorModelName,
      })
    }
  }, [status, send])

  const handleCreateStart = useCallback(() => {
    setShowNewDialog(true)
  }, [])

  const handleCreateConfirm = useCallback((opts: {
    templateId?: string
    agentPrompt?: string
    auditPrompt?: string
    reflectionEnabled: boolean
    executorModel?: string
    auditorModel?: string
  }) => {
    pendingCreateOptsRef.current = {
      agentPrompt: opts.agentPrompt,
      auditPrompt: opts.auditPrompt,
      reflectionEnabled: opts.reflectionEnabled,
      executorModel: opts.executorModel,
      auditorModel: opts.auditorModel,
    }
    send({
      type: 'session:create',
      templateId: opts.templateId,
      agentPrompt: opts.agentPrompt,
      auditPrompt: opts.auditPrompt,
      reflectionEnabled: opts.reflectionEnabled,
    })
    setShowNewDialog(false)
  }, [send])

  const handleCreateCancel = useCallback(() => {
    setShowNewDialog(false)
  }, [])

  const handleSelect = useCallback((id: string) => {
    setMode('chat')
    setActiveId(id)
  }, [])

  const handleClose = useCallback((id: string) => {
    send({ type: 'session:close', sessionId: id })
  }, [send])

  const handleRename = useCallback((id: string, name: string) => {
    setSessions(prev => prev.map(s => s.id === id ? { ...s, name } : s))
  }, [])

  const handlePin = useCallback((id: string, pinned: boolean) => {
    setSessions(prev => prev.map(s => s.id === id ? { ...s, pinned } : s))
  }, [])

  const handleExport = useCallback((id: string) => {
    const session = sessionsRef.current.find(s => s.id === id)
    if (!session) return
    const lines: string[] = []
    const localeStr = locale === 'en' ? 'en-US' : 'zh-CN'
    const name = session.name || t('app.export.defaultName', { date: new Date(session.createdAt).toLocaleDateString(localeStr) })
    const execModelId = session.executorModel ?? executorModel
    const assistantLabel = models.find(m => m.id === execModelId)?.name || (locale === 'en' ? 'Assistant' : '助手')
    lines.push(`# ${name}`)
    lines.push(t('app.export.time', { time: new Date().toLocaleString(localeStr) }))
    lines.push('')
    for (const msg of session.messages) {
      if (msg.role === 'user') {
        lines.push(`## ${locale === 'en' ? 'User' : '用户'}\n${msg.content}\n`)
      } else {
        lines.push(`## ${assistantLabel}\n${msg.content}\n`)
      }
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${name}.md`
    a.click()
    URL.revokeObjectURL(url)
  }, [models, executorModel, t, locale])

  const handleMaxCyclesChange = useCallback((value: number) => {
    send({ type: 'config:update', maxCycles: value })
  }, [send])

  const handleExecutorModelChange = useCallback((value: string) => {
    setExecutorModel(value)
    send({ type: 'config:update', executorModel: value })
  }, [send])

  const handleAuditorModelChange = useCallback((value: string) => {
    setAuditorModel(value)
    send({ type: 'config:update', auditorModel: value })
  }, [send])

  const handleExecutorModelNameChange = useCallback((value: string) => {
    setExecutorModelName(value)
    send({ type: 'config:update', executorModelName: value })
  }, [send])

  const handleAuditorModelNameChange = useCallback((value: string) => {
    setAuditorModelName(value)
    send({ type: 'config:update', auditorModelName: value })
  }, [send])

  const handleSessionExecutorModelChange = useCallback((value: string) => {
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeId ? { ...s, executorModel: value } : s
      )
    )
  }, [activeId])

  const handleSessionAuditorModelChange = useCallback((value: string) => {
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeId ? { ...s, auditorModel: value } : s
      )
    )
  }, [activeId])

  const handleSend = useCallback((content: string) => {
    if (!activeId) return
    const activeSession = sessions.find(s => s.id === activeId)
    const reflectionEnabled = activeSession?.reflectionEnabled ?? true
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeId
          ? { ...s, messages: [...s.messages, { role: 'user', content }] }
          : s
      )
    )
    const restore = activeSession ? {
      executorModel: activeSession.executorModel ?? executorModel,
      auditorModel: activeSession.auditorModel ?? auditorModel,
      executorModelName: activeSession.executorModelName ?? executorModelName,
      auditorModelName: activeSession.auditorModelName ?? auditorModelName,
      agentPrompt: activeSession.agentPrompt,
      auditPrompt: activeSession.auditPrompt,
      reflectionEnabled: activeSession.reflectionEnabled,
      history: activeSession.messages.map(m => ({
        role: m.role as 'user' | 'assistant' | 'system',
        content: m.content,
      })),
    } : undefined
    send({ type: 'chat:message', sessionId: activeId, content, reflectionEnabled, restore })
  }, [activeId, sessions, send, executorModel, auditorModel, executorModelName, auditorModelName])

  const handleReflectionToggle = useCallback((enabled: boolean) => {
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeId ? { ...s, reflectionEnabled: enabled } : s
      )
    )
  }, [activeId])

  const handleAuditPromptChange = useCallback((promptId: string) => {
    const tpl = templates.find(t => t.id === promptId)
    if (!tpl) return
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeId ? { ...s, auditPrompt: tpl.auditPrompt } : s
      )
    )
  }, [activeId, templates])

  const handleTemplateCreate = useCallback((data: { name: string; agentPrompt: string; auditPrompt: string; persist: boolean }) => {
    send({
      type: 'template:create',
      name: data.name,
      agentPrompt: data.agentPrompt,
      auditPrompt: data.auditPrompt,
      persist: data.persist,
    })
  }, [send])

  const handleTemplateUpdate = useCallback((id: string, data: { name?: string; agentPrompt?: string; auditPrompt?: string }) => {
    send({ type: 'template:update', id, ...data })
  }, [send])

  const handleTemplateDelete = useCallback((id: string) => {
    send({ type: 'template:delete', id })
  }, [send])

  const handleModelsSave = useCallback((newModels: ModelConfig[]) => {
    send({ type: 'config:save-models', models: newModels })
  }, [send])

  const activeSession = sessions.find((s) => s.id === activeId)
  const activeCyclePhase: CyclePhase = activeId ? (cyclePhaseMap[activeId] ?? 'idle') : 'idle'
  const activeCurrentRound: number = activeId ? (currentRoundMap[activeId] ?? 0) : 0
  const activeReflectionEnabled = activeSession?.reflectionEnabled ?? true
  const defaultAuditPrompt = templates.find(t => t.id === 'default')?.auditPrompt || ''
  const activeAuditPrompt = activeSession?.auditPrompt || defaultAuditPrompt
  const activeTemplateId = activeAuditPrompt
    ? templates.find(t => t.auditPrompt === activeAuditPrompt)?.id || 'custom'
    : 'default'
  const activeExecutorModel = activeSession?.executorModel ?? executorModel
  const activeAuditorModel = activeSession?.auditorModel ?? auditorModel
  const activeExecutorModelName = activeSession?.executorModelName ?? executorModelName
  const activeAuditorModelName = activeSession?.auditorModelName ?? auditorModelName

  const auditPromptOptions = templates.map(t => ({
    id: t.id,
    name: t.name,
    prompt: t.auditPrompt,
  }))

  return (
    <div className="app-container">
      <div className="sidebar">
        <div className={`sidebar-tools ${toolbarExpanded ? 'expanded' : ''}`}>
          <div className="sidebar-tools-inner">
            {toolbarExpanded ? (
              <div className="sidebar-tools-header">
                <span className="sidebar-tools-title">斧具</span>
                <button
                  className="sidebar-tools-header-toggle"
                  onClick={() => setToolbarExpanded(p => !p)}
                  title={t('sidebar.collapse')}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 7v10"/>
                    <path d="M17 7l-5 5 5 5"/>
                  </svg>
                </button>
              </div>
            ) : (
              <button
                className="sidebar-tools-expand-btn"
                onClick={() => setToolbarExpanded(p => !p)}
                title={t('sidebar.expand')}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 7v10"/>
                  <path d="M11 7l5 5-5 5"/>
                </svg>
              </button>
            )}
            <button
              className={`sidebar-tool-btn ${mode === 'chat' ? 'active' : ''}`}
              onClick={() => setMode('chat')}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
              </svg>
              {toolbarExpanded && <span>{t('tab.chat')}</span>}
            </button>
            <button
              className={`sidebar-tool-btn ${mode === 'translate' ? 'active' : ''}`}
              onClick={() => setMode('translate')}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/>
                <line x1="2" y1="12" x2="22" y2="12"/>
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
              </svg>
              {toolbarExpanded && <span>{t('tab.translate')}</span>}
            </button>
            <button
              className={`sidebar-tool-btn ${mode === 'prompts' ? 'active' : ''}`}
              onClick={() => setMode('prompts')}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <polyline points="14 2 14 8 20 8"/>
                <line x1="16" y1="13" x2="8" y2="13"/>
                <line x1="16" y1="17" x2="8" y2="17"/>
              </svg>
              {toolbarExpanded && <span>{t('tab.prompts')}</span>}
            </button>
            <div className="sidebar-tools-spacer" />
            {toolbarExpanded ? (
              <div className="locale-switcher" role="group" aria-label={t('locale.switcher.aria')}>
                <button
                  type="button"
                  className={`locale-switcher-btn${locale === 'zh' ? ' is-active' : ''}`}
                  onClick={() => setLocale('zh')}
                  aria-pressed={locale === 'zh'}
                  title={t('locale.zh')}
                >
                  {t('locale.zh')}
                </button>
                <button
                  type="button"
                  className={`locale-switcher-btn${locale === 'en' ? ' is-active' : ''}`}
                  onClick={() => setLocale('en' as Locale)}
                  aria-pressed={locale === 'en'}
                  title={t('locale.en')}
                >
                  EN
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="locale-toggle-btn"
                onClick={() => setLocale(locale === 'zh' ? 'en' as Locale : 'zh')}
                title={locale === 'zh' ? t('locale.en') : t('locale.zh')}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10"/>
                  <line x1="2" y1="12" x2="22" y2="12"/>
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
                </svg>
                <span className="locale-toggle-badge">{locale === 'zh' ? '中' : 'EN'}</span>
              </button>
            )}
            <button
              className="sidebar-tools-toggle"
              onClick={() => setToolbarExpanded(p => !p)}
              title={toolbarExpanded ? t('sidebar.collapse') : t('sidebar.expand')}
            >
              {toolbarExpanded ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 7v10"/>
                  <path d="M17 7l-5 5 5 5"/>
                </svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 7v10"/>
                  <path d="M11 7l5 5-5 5"/>
                </svg>
              )}
              {toolbarExpanded && <span>{t('sidebar.collapse')}</span>}
            </button>
          </div>
        </div>
        {mode === 'chat' && (
        <div className={`sidebar-main${historyCollapsed ? ' collapsed' : ''}`}>
          <div className="sidebar-main-body">
            <div className="sidebar-content">
              <Sidebar
                sessions={sessions.map((s) => ({ id: s.id, createdAt: s.createdAt, name: s.name, pinned: s.pinned, messages: s.messages }))}
                activeSessionId={activeId}
                onSelect={handleSelect}
                onClose={handleClose}
                onCreate={handleCreateStart}
                onRename={handleRename}
                onPin={handlePin}
                onExport={handleExport}
                collapsed={historyCollapsed}
                onToggleCollapse={() => setHistoryCollapsed(p => !p)}
              />
            </div>
          </div>
          <div className="sidebar-footer">
            <div className="connection-status">
              <div className="status-item">
                <div className={`status-dot ${status}`}></div>
                <span>{t(`status.${status}`)}</span>
              </div>
            </div>
            <button
              onClick={() => setShowSettings(true)}
              className="settings-toggle"
              aria-haspopup="dialog"
              aria-expanded={showSettings}
            >
              <span className="settings-toggle-icon">⚙</span>
              <span className="settings-toggle-text">{t('settings.title')}</span>
              <span className="settings-toggle-hint">{t('settings.hint')}</span>
            </button>
             <SettingsPanel
              open={showSettings}
              onClose={() => setShowSettings(false)}
              maxCycles={maxCycles}
              onMaxCyclesChange={handleMaxCyclesChange}
              executorModel={executorModel}
              auditorModel={auditorModel}
              executorModelName={executorModelName}
              auditorModelName={auditorModelName}
              onExecutorModelChange={handleExecutorModelChange}
              onAuditorModelChange={handleAuditorModelChange}
              onExecutorModelNameChange={handleExecutorModelNameChange}
              onAuditorModelNameChange={handleAuditorModelNameChange}
              templates={templates}
              onTemplateCreate={handleTemplateCreate}
              onTemplateUpdate={handleTemplateUpdate}
              onTemplateDelete={handleTemplateDelete}
              models={models}
              onModelsSave={handleModelsSave}
            />
          </div>
        </div>
        )}
      </div>
      <div className="main-content">
        {historyCollapsed && mode === 'chat' && (
          <div className="expand-sidebar-trigger" onClick={() => setHistoryCollapsed(false)} title={t('sidebar.expand')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 6l6 6-6 6"/>
            </svg>
          </div>
        )}
        {mode === 'chat' ? (
          activeSession ? (
            <>
              <div className="main-header">
                <ProgressIndicator
                  phase={activeCyclePhase}
                  currentRound={activeCurrentRound}
                  totalCycles={totalCycles}
                  executorModel={activeExecutorModel}
                  auditorModel={activeAuditorModel}
                  models={models}
                  showNodes={activeReflectionEnabled}
                />
              </div>
              <div className="main-body">
                  <ChatWindow
                    sessionId={activeSession.id}
                    messages={activeSession.messages}
                    onSend={handleSend}
                    disabled={status !== 'connected' || activeCyclePhase !== 'idle'}
                    executorModel={activeExecutorModel}
                    auditorModel={activeAuditorModel}
                    reflectionEnabled={activeReflectionEnabled}
                    onReflectionToggle={handleReflectionToggle}
                    auditPrompts={auditPromptOptions}
                    currentAuditPromptId={activeTemplateId}
                    onAuditPromptChange={handleAuditPromptChange}
                    onExecutorModelChange={handleSessionExecutorModelChange}
                    onAuditorModelChange={handleSessionAuditorModelChange}
                    models={models}
                  />
              </div>
            </>
          ) : (
            <div className="empty-state">
              <p className="empty-state-text">
                {sessions.length === 0 ? t('app.empty.create') : t('app.empty.select')}
              </p>
              {sessions.length === 0 && (
                <button onClick={handleCreateStart} className="chat-button">
                  {t('sidebar.create')}
                </button>
              )}
            </div>
          )
        ) : mode === 'prompts' ? (
          <PromptTools
            prompts={prompts}
            onCreate={(name, content) => send({ type: 'prompt:create', name, content })}
            onUpdate={(id, data) => send({ type: 'prompt:update', id, ...data })}
            onDelete={(id) => send({ type: 'prompt:delete', id })}
          />
        ) : (
          <TranslationTab />
        )}
      </div>

      <NewDialogModal
        open={showNewDialog}
        templates={templates}
        models={models}
        defaultExecutorModel={executorModel}
        defaultAuditorModel={auditorModel}
        onConfirm={handleCreateConfirm}
        onCancel={handleCreateCancel}
      />

      {globalError && (
        <div className="global-error-toast" role="alert" aria-live="assertive">
          <svg className="global-error-toast-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10"/>
            <line x1="12" y1="8" x2="12" y2="12"/>
            <line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
          <span className="global-error-toast-text">{globalError}</span>
          <button
            type="button"
            className="global-error-toast-close"
            onClick={() => setGlobalError(null)}
            aria-label={t('error.toast.close')}
          >
            ×
          </button>
        </div>
      )}
    </div>
  )
}
