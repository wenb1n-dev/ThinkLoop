import { useState, useRef, useEffect, useLayoutEffect, useCallback, memo, useMemo } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import type { AuditReport, ModelConfig } from '../shared/types'
import { useI18n } from './i18n'
import './highlight.css'

interface RoundDetail {
  round: number
  auditReport: AuditReport
  preAuditContent: string
  reflectionContent: string
}

interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  rounds?: RoundDetail[]
}

interface ChatWindowProps {
  sessionId: string
  messages: ChatMessage[]
  onSend: (content: string) => void
  disabled?: boolean
  executorModel: string
  auditorModel: string
  reflectionEnabled: boolean
  onReflectionToggle: (enabled: boolean) => void
  auditPrompts: Array<{ id: string; name: string; prompt: string }>
  currentAuditPromptId: string
  onAuditPromptChange: (id: string) => void
  onExecutorModelChange: (model: string) => void
  onAuditorModelChange: (model: string) => void
  models: ModelConfig[]
}

function extractText(node: any): string {
  if (node == null) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(extractText).join('')
  if (node.props?.children) return extractText(node.props.children)
  return ''
}

function CodeBlock({ children, className }: { children?: React.ReactNode; className?: string }) {
  const [copied, setCopied] = useState(false)
  const preRef = useRef<HTMLPreElement>(null)

  const lang = className?.match(/language-(\w+)/)?.[1] ?? ''

  const handleCopy = useCallback(async () => {
    const text = preRef.current?.innerText ?? extractText(children)
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
      } else {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        document.body.removeChild(ta)
      }
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch (err) {
      console.error('[ChatWindow] Copy failed:', err)
    }
  }, [children])

  return (
    <div className="code-block-wrapper">
      <div className="code-block-header">
        <span className="code-lang-label">{lang}</span>
        <button
          type="button"
          className="code-copy-btn"
          onClick={handleCopy}
          aria-label={copied ? 'copied' : 'copy code'}
        >
          {copied ? '已复制' : '复制'}
        </button>
      </div>
      <pre ref={preRef} className={className}>{children}</pre>
    </div>
  )
}

const MessageItem = memo(({ message, messageIndex, onShowAudit }: { message: ChatMessage; messageIndex: number; onShowAudit?: (msg: ChatMessage) => void }) => {
  return (
    <div className={`message ${message.role === 'user' ? 'user' : 'assistant'}`} data-idx={messageIndex} data-role={message.role}>
      {message.role === 'user' ? (
        <div className="markdown-content user-text">{message.content}</div>
      ) : (
        <div className="markdown-content">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeHighlight]}
            components={{
              pre: ({ children }: any) => {
                const codeClassName = children?.props?.className ?? ''
                return <CodeBlock className={codeClassName}>{children}</CodeBlock>
              },
              code: ({ node, inline, className, children, ...props }: any) => {
                return (
                  <code className={className} {...props}>
                    {children}
                  </code>
                )
              },
            }}
          >
            {message.content}
          </ReactMarkdown>
        </div>
      )}
      {message.rounds && message.rounds.length > 0 && (
        <button type="button" className="audit-badge" onClick={() => onShowAudit?.(message)}>
          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
            <path d="M8 1l2 5h5l-4 3.5 1.5 5L8 11.5 3.5 14.5 5 9.5 1 6h5z" fill="none" stroke="currentColor" strokeWidth="1.2" />
          </svg>
          审核报告 {message.rounds.length} 轮
          <svg className="audit-badge-arrow" viewBox="0 0 16 16" width="10" height="10" aria-hidden="true">
            <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
    </div>
  )
})

MessageItem.displayName = 'MessageItem'

const verdictLabels: Record<string, string> = {
  pass: '通过',
  needs_improvement: '需改进',
}

const severityLabels: Record<string, string> = {
  high: '高',
  medium: '中',
  low: '低',
}

const severityColors: Record<string, string> = {
  high: '#ef4444',
  medium: '#f59e0b',
  low: '#22c55e',
}

function scoreColor(score: number): string {
  if (score >= 9) return '#22c55e'
  if (score >= 5) return '#f59e0b'
  return '#ef4444'
}

function roundVerdictColor(verdict: string): string {
  return verdict === 'pass' ? '#22c55e' : '#f59e0b'
}

function roundVerdictBg(verdict: string): string {
  return verdict === 'pass' ? 'rgba(34,197,94,0.1)' : 'rgba(245,158,11,0.1)'
}

function SummaryDot({ verdict }: { verdict: string }) {
  return (
    <span
      className="audit-step-dot"
      style={{ background: roundVerdictColor(verdict) }}
    />
  )
}

const CollapsibleContent = memo(({ label, icon, children }: { label: string; icon: React.ReactNode; children: React.ReactNode }) => {
  const [open, setOpen] = useState(false)
  return (
    <div className="audit-collapse">
      <button type="button" className="audit-collapse-trigger" onClick={() => setOpen(v => !v)}>
        <span className="audit-collapse-icon">{icon}</span>
        <span>{label}</span>
        <svg className={`audit-collapse-chevron ${open ? 'is-open' : ''}`} viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">
          <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && <div className="audit-collapse-body">{children}</div>}
    </div>
  )
})
CollapsibleContent.displayName = 'CollapsibleContent'

const AuditDrawer = memo(({ rounds, onClose }: { rounds: RoundDetail[]; onClose: () => void }) => {
  const [activeRound, setActiveRound] = useState(rounds[rounds.length - 1]?.round ?? 1)
  const [closing, setClosing] = useState(false)
  const activeRoundData = rounds.find(r => r.round === activeRound)

  const handleClose = useCallback(() => {
    setClosing(true)
    setTimeout(() => onClose(), 200)
  }, [onClose])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') handleClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [handleClose])

  return (
    <div className={`audit-drawer-overlay ${closing ? 'is-closing' : ''}`} onClick={handleClose} aria-hidden="true">
      <div className={`audit-drawer ${closing ? 'is-closing' : ''}`} role="dialog" aria-label="审核报告" onClick={e => e.stopPropagation()}>
        <div className="audit-drawer-header">
          <span className="audit-drawer-title">审核报告</span>
          <button type="button" className="audit-drawer-close" onClick={handleClose} aria-label="关闭">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="audit-drawer-tabs" role="tablist">
          {rounds.map(r => {
            const isActive = r.round === activeRound
            return (
              <button
                key={r.round}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`audit-drawer-tab ${isActive ? 'is-active' : ''}`}
                onClick={() => setActiveRound(r.round)}
              >
                <SummaryDot verdict={r.auditReport.verdict} />
                <span className="audit-drawer-tab-label">第{r.round}轮</span>
                <span className="audit-drawer-tab-score" style={{ color: scoreColor(r.auditReport.overall_score) }}>
                  {r.auditReport.overall_score}
                </span>
                <span className={`audit-drawer-tab-verdict ${r.auditReport.verdict === 'pass' ? 'is-pass' : 'is-improve'}`}>
                  {verdictLabels[r.auditReport.verdict]}
                </span>
              </button>
            )
          })}
        </div>

        <div className="audit-drawer-body">
          {activeRoundData && (
            <div className="audit-panel" role="tabpanel">
              <div className="audit-panel-header">
                <span className="audit-panel-score" style={{ color: scoreColor(activeRoundData.auditReport.overall_score) }}>
                  {activeRoundData.auditReport.overall_score}
                </span>
                <div className="audit-panel-meta">
                  <span className="audit-panel-verdict" style={{
                    color: roundVerdictColor(activeRoundData.auditReport.verdict),
                    background: roundVerdictBg(activeRoundData.auditReport.verdict),
                  }}>
                    {verdictLabels[activeRoundData.auditReport.verdict]}
                  </span>
                  <span className="audit-panel-issues-label">{activeRoundData.auditReport.issues.length} 个问题</span>
                </div>
              </div>

              <div className="audit-panel-body">
                <div className="audit-panel-section">
                  <div className="audit-panel-section-title">审核前内容</div>
                  <div className="audit-md-body">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      rehypePlugins={[rehypeHighlight]}
                      components={{
                        pre: ({ children }: any) => {
                          const codeClassName = children?.props?.className ?? ''
                          return <CodeBlock className={codeClassName}>{children}</CodeBlock>
                        },
                        code: ({ node, inline, className, children, ...props }: any) => (
                          <code className={className} {...props}>{children}</code>
                        ),
                      }}
                    >
                      {activeRoundData.preAuditContent}
                    </ReactMarkdown>
                  </div>
                </div>

                <div className="audit-panel-section">
                  <div className="audit-panel-section-title">发现的问题</div>
                  {activeRoundData.auditReport.issues.length === 0 ? (
                    <div className="audit-panel-empty">所有检查项均通过 ✓</div>
                  ) : (
                    <div className="audit-issues">
                      {activeRoundData.auditReport.issues.map((issue, i) => (
                        <div key={i} className="audit-issue-card">
                          <div className="audit-issue-bar" style={{ background: severityColors[issue.severity] }} />
                          <div className="audit-issue-content">
                            <div className="audit-issue-top">
                              <span className="audit-issue-severity" style={{ background: severityColors[issue.severity] }}>
                                <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">
                                  <path d="M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM7.25 5a.75.75 0 011.5 0v3.5a.75.75 0 01-1.5 0V5zM8 11.5A.75.75 0 118 10a.75.75 0 010 1.5z" fill="currentColor" />
                                </svg>
                                {severityLabels[issue.severity]}
                              </span>
                              <span className="audit-issue-idx">#{i + 1}</span>
                            </div>
                            <div className="audit-issue-desc">{issue.description}</div>
                            <div className="audit-issue-suggestion">
                              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                                <path d="M8 2a6 6 0 100 12A6 6 0 008 2zm.5 3.5v3h-3v-1h2v-2h1zM8 11a.75.75 0 110-1.5.75.75 0 010 1.5z" fill="currentColor" />
                              </svg>
                              <span>{issue.suggestion}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {activeRoundData.reflectionContent && activeRoundData.reflectionContent !== activeRoundData.preAuditContent && (
                  <div className="audit-panel-section">
                    <div className="audit-panel-section-title">反思后输出</div>
                    <div className="audit-md-body">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        rehypePlugins={[rehypeHighlight]}
                        components={{
                          pre: ({ children }: any) => {
                            const codeClassName = children?.props?.className ?? ''
                            return <CodeBlock className={codeClassName}>{children}</CodeBlock>
                          },
                          code: ({ node, inline, className, children, ...props }: any) => (
                            <code className={className} {...props}>{children}</code>
                          ),
                        }}
                      >
                        {activeRoundData.reflectionContent}
                      </ReactMarkdown>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
})

export default function ChatWindow({
  sessionId, messages, onSend, disabled,
  executorModel, auditorModel,
  reflectionEnabled, onReflectionToggle,
  auditPrompts, currentAuditPromptId, onAuditPromptChange,
  onExecutorModelChange, onAuditorModelChange,
  models,
}: ChatWindowProps) {
  const { t } = useI18n()
  const [input, setInput] = useState('')
  const [showTemplateMenu, setShowTemplateMenu] = useState(false)
  const [showExecutorMenu, setShowExecutorMenu] = useState(false)
  const [showAuditorMenu, setShowAuditorMenu] = useState(false)
  const [warning, setWarning] = useState<string | null>(null)
  const [attentionExecutor, setAttentionExecutor] = useState(false)
  const [attentionAuditor, setAttentionAuditor] = useState(false)
  const warningTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const attentionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const templateWrapRef = useRef<HTMLDivElement>(null)
  const executorWrapRef = useRef<HTMLDivElement>(null)
  const auditorWrapRef = useRef<HTMLDivElement>(null)
  const isUserScrollingRef = useRef(false)
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const prevMessagesLengthRef = useRef(0)
  const lastContentRef = useRef('')

  const userMessageIndices = useMemo(() => {
    const indices: number[] = []
    messages.forEach((m, i) => { if (m.role === 'user') indices.push(i) })
    return indices
  }, [messages])

  const [activeUserIdx, setActiveUserIdx] = useState<number>(-1)
  const [showAnchorMenu, setShowAnchorMenu] = useState(false)
  const [auditTarget, setAuditTarget] = useState<ChatMessage | null>(null)
  const [showScrollBtn, setShowScrollBtn] = useState(false)
  const userMessageIndicesRef = useRef(userMessageIndices)
  userMessageIndicesRef.current = userMessageIndices
  const anchorWrapRef = useRef<HTMLDivElement>(null)
  const anchorHoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const modelLabelMap = useMemo(() => {
    const map: Record<string, string> = {}
    for (const m of models) {
      map[m.id] = m.name
    }
    return map
  }, [models])

  const executorLabel = executorModel ? (modelLabelMap[executorModel] || executorModel) : t('composer.unselected')
  const auditorLabel = auditorModel ? (modelLabelMap[auditorModel] || auditorModel) : t('composer.unselected')
  const executorPlaceholder = executorModel

  useEffect(() => {
    if (!showTemplateMenu) return
    const onDocClick = (e: MouseEvent) => {
      if (templateWrapRef.current && !templateWrapRef.current.contains(e.target as Node)) {
        setShowTemplateMenu(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [showTemplateMenu])

  useEffect(() => {
    if (!showExecutorMenu) return
    const onDocClick = (e: MouseEvent) => {
      if (executorWrapRef.current && !executorWrapRef.current.contains(e.target as Node)) {
        setShowExecutorMenu(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [showExecutorMenu])

  useEffect(() => {
    if (!showAuditorMenu) return
    const onDocClick = (e: MouseEvent) => {
      if (auditorWrapRef.current && !auditorWrapRef.current.contains(e.target as Node)) {
        setShowAuditorMenu(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [showAuditorMenu])

  function handleAnchorMouseEnter() {
    if (anchorHoverTimer.current) clearTimeout(anchorHoverTimer.current)
    setShowAnchorMenu(true)
  }

  function handleAnchorMouseLeave() {
    anchorHoverTimer.current = setTimeout(() => setShowAnchorMenu(false), 150)
  }

  useLayoutEffect(() => {
    if (listRef.current) {
      void listRef.current.scrollHeight
      listRef.current.scrollTop = listRef.current.scrollHeight
    }
    prevMessagesLengthRef.current = messages.length
    lastContentRef.current = JSON.stringify(messages)
  }, [sessionId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const currentLength = messages.length
    const prevLength = prevMessagesLengthRef.current
    const currentContent = JSON.stringify(messages)

    const hasNewMessage = currentLength > prevLength
    const contentChanged = currentContent !== lastContentRef.current

    if (hasNewMessage || contentChanged) {
      prevMessagesLengthRef.current = currentLength
      lastContentRef.current = currentContent

      if (hasNewMessage && !isUserScrollingRef.current) {
        console.log('[ChatWindow] Auto-scrolling to bottom due to new message')
        setTimeout(() => {
          if (listRef.current) {
            listRef.current.scrollTo({
              top: listRef.current.scrollHeight,
              behavior: 'smooth'
            })
          }
        }, 100)
      }
    }
  }, [messages])

  useEffect(() => {
    const listElement = listRef.current
    if (!listElement) return

    const handleScroll = () => {
      isUserScrollingRef.current = true
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current)
      scrollTimeoutRef.current = setTimeout(() => {
        isUserScrollingRef.current = false
      }, 2000)
      const el = listRef.current
      if (el) {
        setShowScrollBtn(el.scrollHeight - el.scrollTop - el.clientHeight > 100)
      }
    }

    listElement.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      listElement.removeEventListener('scroll', handleScroll)
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current)
    }
  }, [])

  useEffect(() => {
    const container = listRef.current
    if (!container) return
    const c = container

    function updateActiveAnchor() {
      const indices = userMessageIndicesRef.current
      if (indices.length === 0) {
        setActiveUserIdx(-1)
        return
      }
      const scrollCenter = c.scrollTop + c.clientHeight / 2
      let found = -1
      for (const msgIdx of indices) {
        const el = c.querySelector(`[data-idx="${msgIdx}"]`) as HTMLElement | null
        if (!el) continue
        if (el.offsetTop <= scrollCenter) found = msgIdx
        else break
      }
      setActiveUserIdx(found)
    }

    updateActiveAnchor()
    c.addEventListener('scroll', updateActiveAnchor, { passive: true })
    return () => c.removeEventListener('scroll', updateActiveAnchor)
  }, [])

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      const newHeight = Math.max(24, Math.min(textareaRef.current.scrollHeight, 80))
      textareaRef.current.style.height = `${newHeight}px`
    }
  }, [input])

  useEffect(() => {
    return () => {
      if (warningTimerRef.current) clearTimeout(warningTimerRef.current)
      if (attentionTimerRef.current) clearTimeout(attentionTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (executorModel && attentionExecutor) setAttentionExecutor(false)
  }, [executorModel, attentionExecutor])

  useEffect(() => {
    if ((!reflectionEnabled || auditorModel) && attentionAuditor) setAttentionAuditor(false)
  }, [auditorModel, reflectionEnabled, attentionAuditor])

  useEffect(() => {
    if (!warning) return
    const stillMissing =
      !executorModel || (reflectionEnabled && !auditorModel)
    if (!stillMissing) {
      setWarning(null)
      if (warningTimerRef.current) clearTimeout(warningTimerRef.current)
    }
  }, [executorModel, auditorModel, reflectionEnabled, warning])

  function handleSend() {
    if (!input.trim() || disabled) return

    const missingExec = !executorModel
    const missingAud = reflectionEnabled && !auditorModel

    if (missingExec || missingAud) {
      let msg = ''
      if (missingExec && missingAud) {
        msg = t('composer.warn.bothMissing')
      } else if (missingExec) {
        msg = t('composer.warn.executorMissing')
      } else {
        msg = t('composer.warn.auditorMissing')
      }

      setWarning(msg)
      setAttentionExecutor(missingExec)
      setAttentionAuditor(missingAud)

      if (warningTimerRef.current) clearTimeout(warningTimerRef.current)
      if (attentionTimerRef.current) clearTimeout(attentionTimerRef.current)
      warningTimerRef.current = setTimeout(() => setWarning(null), 4500)
      attentionTimerRef.current = setTimeout(() => {
        setAttentionExecutor(false)
        setAttentionAuditor(false)
      }, 1800)
      return
    }

    setWarning(null)
    onSend(input.trim())
    setInput('')
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const scrollToMessage = useCallback((msgIdx: number) => {
    const el = listRef.current?.querySelector(`[data-idx="${msgIdx}"]`) as HTMLElement | null
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [])

  const scrollToBottom = useCallback(() => {
    if (listRef.current) {
      listRef.current.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
    }
  }, [])

  function getAnchorSummary(content: string): string {
    const cleaned = content.replace(/\n/g, ' ').trim()
    return cleaned.length > 60 ? cleaned.slice(0, 60) + '...' : cleaned
  }

  const currentTemplateName =
    auditPrompts.find(p => p.id === currentAuditPromptId)?.name || t('composer.template.default')

  return (
    <>
      <div className="chat-window">
        <div ref={listRef} className="chat-messages">
          {messages.length === 0 ? (
            <div className="chat-empty-state" role="region" aria-label="ThinkLoop 介绍">
              <div className="chat-empty-mark" aria-hidden="true">
                <svg viewBox="0 0 48 48" width="44" height="44">
                  <path
                    d="M38 18a14 14 0 0 0-26-2"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <path d="M38 8v10h-10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                  <path
                    d="M10 30a14 14 0 0 0 26 2"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <path d="M10 40V30h10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <h1 className="chat-empty-title">ThinkLoop</h1>
              <p className="chat-empty-tagline">
                <span className="chat-empty-keywords">{t('empty.tagline')}</span>
                <span className="chat-empty-desc">{t('empty.desc')}</span>
              </p>
              <a
                href="https://github.com/wenb1n-dev/ThinkLoop"
                target="_blank"
                rel="noopener noreferrer"
                className="chat-empty-github"
                aria-label={t('empty.cta.aria')}
              >
                <svg className="chat-empty-github-star" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
                  <path
                    d="M8 1.5l2.06 4.18 4.61.67-3.34 3.25.79 4.6L8 12.02l-4.12 2.18.79-4.6L1.33 6.35l4.61-.67L8 1.5z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>{t('empty.cta')}</span>
                <svg className="chat-empty-github-arrow" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                  <path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </a>
              <p className="chat-empty-repo">wenb1n-dev/ThinkLoop</p>
            </div>
          ) : (
            messages.map((m, i) => (
              <MessageItem key={`${m.role}-${i}`} message={m} messageIndex={i} onShowAudit={setAuditTarget} />
            ))
          )}
          {showScrollBtn && (
            <button type="button" className="scroll-bottom-btn" onClick={scrollToBottom} aria-label="回到底部">
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                <path d="M8 2v10.5M3.5 8l4.5 4.5L12.5 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
        </div>
        {userMessageIndices.length > 0 && (
          <div
            className="anchor-nav"
            ref={anchorWrapRef}
            onMouseEnter={handleAnchorMouseEnter}
            onMouseLeave={handleAnchorMouseLeave}
          >
            {userMessageIndices.map((msgIdx, i) => (
              <div
                key={msgIdx}
                className={`anchor-dot ${activeUserIdx === msgIdx ? 'is-active' : ''}`}
                aria-label={t('chat.anchorDot.aria', { n: i + 1 })}
              >
                <span aria-hidden="true">—</span>
              </div>
            ))}
            {showAnchorMenu && (
              <div
                className="anchor-menu"
                role="listbox"
                aria-label={t('chat.anchorMenu.aria')}
                onMouseEnter={handleAnchorMouseEnter}
                onMouseLeave={handleAnchorMouseLeave}
              >
                {userMessageIndices.map((msgIdx, i) => {
                  const selected = msgIdx === activeUserIdx
                  return (
                    <button
                      key={msgIdx}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`anchor-menu-item ${selected ? 'is-selected' : ''}`}
                      onClick={() => {
                        scrollToMessage(msgIdx)
                        setShowAnchorMenu(false)
                      }}
                    >
                      <span className="anchor-menu-idx">#{i + 1}</span>
                      <span className="anchor-menu-summary">{getAnchorSummary(messages[msgIdx].content)}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}
        <div className="composer">
          {warning && (
            <div className="composer-warning" role="alert" aria-live="assertive">
              <svg className="composer-warning-icon" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
                <path
                  d="M8 1.5l7 12.5H1L8 1.5z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
                <path d="M8 6v3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                <circle cx="8" cy="11.5" r="0.8" fill="currentColor" />
              </svg>
              <span className="composer-warning-text">{warning}</span>
              <button
                type="button"
                className="composer-warning-close"
                onClick={() => setWarning(null)}
                aria-label={t('composer.warn.close')}
              >
                <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                  <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          )}
          <div className={`composer-bar ${disabled ? 'is-disabled' : ''}`}>
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t('composer.placeholder')}
              disabled={disabled}
              className="composer-input"
              rows={1}
            />

            <div className="composer-toolbar">
              <div className="composer-left">
                <button
                  type="button"
                  className={`composer-chip reflection-chip ${reflectionEnabled ? 'is-active' : ''}`}
                  onClick={() => onReflectionToggle(!reflectionEnabled)}
                  disabled={disabled}
                  aria-pressed={reflectionEnabled}
                  title={reflectionEnabled ? t('composer.reflection.on') : t('composer.reflection.off')}
                >
                  {t('composer.reflection')}
                </button>
                <div className="template-picker" ref={templateWrapRef}>
                  <button
                    type="button"
                    className="composer-chip template-chip"
                    onClick={() => setShowTemplateMenu(v => !v)}
                    disabled={disabled || !reflectionEnabled}
                    aria-haspopup="listbox"
                    aria-expanded={showTemplateMenu}
                    title={`${t('composer.template.aria')}: ${currentTemplateName}`}
                  >
                    <span className="template-chip-label">{currentTemplateName}</span>
                    <span className={`template-chip-arrow ${showTemplateMenu ? 'is-open' : ''}`} aria-hidden="true">↑</span>
                  </button>
                  {showTemplateMenu && (
                    <ul className="template-menu" role="listbox" aria-label={t('composer.template.aria')}>
                      {auditPrompts.length === 0 ? (
                        <li className="template-menu-empty">{t('composer.template.empty')}</li>
                      ) : (
                        auditPrompts.map(ap => {
                          const selected = ap.id === currentAuditPromptId
                          return (
                            <li key={ap.id} role="option" aria-selected={selected}>
                              <button
                                type="button"
                                className={`template-menu-item ${selected ? 'is-selected' : ''}`}
                                onClick={() => {
                                  onAuditPromptChange(ap.id)
                                  setShowTemplateMenu(false)
                                }}
                              >
                                <span className="template-menu-name">{ap.name}</span>
                                {selected && (
                                  <svg className="template-menu-check" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                                    <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                  </svg>
                                )}
                              </button>
                            </li>
                          )
                        })
                      )}
                    </ul>
                  )}
                </div>
              </div>

              <div className="composer-right">
                <div className="model-picker" ref={executorWrapRef}>
                  <button
                    type="button"
                    className={`composer-chip model-chip${attentionExecutor ? ' is-attention' : ''}`}
                    onClick={() => { setShowExecutorMenu(v => !v); setShowAuditorMenu(false) }}
                    disabled={disabled}
                    aria-haspopup="listbox"
                    aria-expanded={showExecutorMenu}
                    title={`${t('composer.executor.aria')}: ${executorLabel}`}
                  >
                    <span className="model-chip-label">{t('composer.executor')}</span>
                    <span className={`model-chip-value${!executorModel ? ' is-unset' : ''}`}>{executorLabel}</span>
                    <span className={`template-chip-arrow ${showExecutorMenu ? 'is-open' : ''}`} aria-hidden="true">↑</span>
                  </button>
                  {showExecutorMenu && (
                    <ul className="model-menu" role="listbox" aria-label={t('composer.executor.aria')}>
                      {models.map(m => {
                        const selected = m.id === executorModel
                        return (
                          <li key={m.id} role="option" aria-selected={selected}>
                            <button
                              type="button"
                              className={`template-menu-item ${selected ? 'is-selected' : ''}`}
                              onClick={() => {
                                onExecutorModelChange(m.id)
                                setShowExecutorMenu(false)
                              }}
                            >
                              <span className="template-menu-name">{m.name}</span>
                              {selected && (
                                <svg className="template-menu-check" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                                  <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                              )}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
                <div className="model-picker" ref={auditorWrapRef}>
                  <button
                    type="button"
                    className={`composer-chip model-chip${attentionAuditor ? ' is-attention' : ''}`}
                    onClick={() => { setShowAuditorMenu(v => !v); setShowExecutorMenu(false) }}
                    disabled={disabled}
                    aria-haspopup="listbox"
                    aria-expanded={showAuditorMenu}
                    title={`${t('composer.auditor.aria')}: ${auditorLabel}`}
                  >
                    <span className="model-chip-label">{t('composer.auditor')}</span>
                    <span className={`model-chip-value${!auditorModel ? ' is-unset' : ''}`}>{auditorLabel}</span>
                    <span className={`template-chip-arrow ${showAuditorMenu ? 'is-open' : ''}`} aria-hidden="true">↑</span>
                  </button>
                  {showAuditorMenu && (
                    <ul className="model-menu" role="listbox" aria-label={t('composer.auditor.aria')}>
                      {models.map(m => {
                        const selected = m.id === auditorModel
                        return (
                          <li key={m.id} role="option" aria-selected={selected}>
                            <button
                              type="button"
                              className={`template-menu-item ${selected ? 'is-selected' : ''}`}
                              onClick={() => {
                                onAuditorModelChange(m.id)
                                setShowAuditorMenu(false)
                              }}
                            >
                              <span className="template-menu-name">{m.name}</span>
                              {selected && (
                                <svg className="template-menu-check" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                                  <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                              )}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleSend}
                  disabled={disabled || !input.trim()}
                  className="composer-send"
                  aria-label={t('composer.send')}
                >
                  {t('composer.send')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      {auditTarget && (
        <AuditDrawer rounds={auditTarget.rounds ?? []} onClose={() => setAuditTarget(null)} />
      )}
    </>
  )
}
