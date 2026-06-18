import { useState, useEffect, useCallback, useRef } from 'react'
import type { ModelConfig, ChatTemplate } from '../shared/types'

interface SettingsPanelProps {
  open: boolean
  onClose: () => void
  maxCycles: number
  onMaxCyclesChange: (value: number) => void
  executorModel: string
  auditorModel: string
  executorModelName: string
  auditorModelName: string
  onExecutorModelChange: (value: string) => void
  onAuditorModelChange: (value: string) => void
  onExecutorModelNameChange: (value: string) => void
  onAuditorModelNameChange: (value: string) => void
  templates: ChatTemplate[]
  onTemplateCreate: (data: { name: string; agentPrompt: string; auditPrompt: string; persist: boolean }) => void
  onTemplateUpdate: (id: string, data: { name?: string; agentPrompt?: string; auditPrompt?: string }) => void
  onTemplateDelete: (id: string) => void
  models: ModelConfig[]
  onModelsSave: (models: ModelConfig[]) => void
}

type TabId = 'general' | 'models' | 'templates' | 'llm-config'

const TABS: Array<{ id: TabId; label: string; icon: string }> = [
  { id: 'general', label: '通用', icon: '⚙' },
  { id: 'models', label: '模型角色', icon: '⇄' },
  { id: 'llm-config', label: 'LLM 配置', icon: '🔑' },
  { id: 'templates', label: '模版管理', icon: '📋' },
]

export default function SettingsPanel({
  open, onClose,
  maxCycles, onMaxCyclesChange,
  executorModel, auditorModel, executorModelName, auditorModelName,
  onExecutorModelChange, onAuditorModelChange,
  onExecutorModelNameChange, onAuditorModelNameChange,
  templates, onTemplateCreate, onTemplateUpdate, onTemplateDelete,
  models, onModelsSave,
}: SettingsPanelProps) {
  const [activeTab, setActiveTab] = useState<TabId>('general')
  const [templateFormMode, setTemplateFormMode] = useState<'idle' | 'create' | 'view'>('idle')
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null)
  const [templateName, setTemplateName] = useState('')
  const [templateAgentPrompt, setTemplateAgentPrompt] = useState('')
  const [templateAuditPrompt, setTemplateAuditPrompt] = useState('')
  const [templatePersist, setTemplatePersist] = useState(true)

  // LLM config management state
  const [localModels, setLocalModels] = useState<ModelConfig[]>([])
  const [llmDirty, setLlmDirty] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [showCloseConfirm, setShowCloseConfirm] = useState(false)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)


  function showToast(type: 'success' | 'error', message: string) {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast({ type, message })
    toastTimer.current = setTimeout(() => setToast(null), 3000)
  }

  useEffect(() => {
    if (open) {
      setLocalModels(models.map(m => ({ ...m })))
      setLlmDirty(false)
    }
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current)
    }
  }, [open, models])

  const handleClose = useCallback(() => {
    if (llmDirty) {
      setShowCloseConfirm(true)
      return
    }
    setToast(null)
    onClose()
  }, [llmDirty, onClose])

  const isEditing = editingTemplateId !== null

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, handleClose])

  useEffect(() => {
    if (!open) {
      setTemplateFormMode('idle')
      setEditingTemplateId(null)
    }
  }, [open])

  const resetTemplateForm = useCallback(() => {
    setTemplateFormMode('idle')
    setEditingTemplateId(null)
    setTemplateName('')
    setTemplateAgentPrompt('')
    setTemplateAuditPrompt('')
    setTemplatePersist(true)
  }, [])

  function handleTemplateSave() {
    if (!templateName.trim()) return
    if (isEditing) {
      onTemplateUpdate(editingTemplateId, {
        name: templateName.trim(),
        agentPrompt: templateAgentPrompt.trim(),
        auditPrompt: templateAuditPrompt.trim() || '请审核以下内容：{{TEXT}}',
      })
    } else if (templateFormMode === 'create') {
      onTemplateCreate({
        name: templateName.trim(),
        agentPrompt: templateAgentPrompt.trim(),
        auditPrompt: templateAuditPrompt.trim() || '请审核以下内容：{{TEXT}}',
        persist: templatePersist,
      })
    }
    resetTemplateForm()
  }

  function handleView(tpl: ChatTemplate) {
    setEditingTemplateId(tpl.id)
    setTemplateName(tpl.name)
    setTemplateAgentPrompt(tpl.agentPrompt)
    setTemplateAuditPrompt(tpl.auditPrompt)
    setTemplateFormMode('view')
  }

  function handleEdit(tpl: ChatTemplate) {
    setEditingTemplateId(tpl.id)
    setTemplateName(tpl.name)
    setTemplateAgentPrompt(tpl.agentPrompt)
    setTemplateAuditPrompt(tpl.auditPrompt)
    setTemplateFormMode('create')
  }

  function handleDelete(id: string) {
    if (confirm('确认删除此模版？')) {
      onTemplateDelete(id)
    }
  }

  const customTemplates = templates.filter(t => !t.builtIn)

  const modelLabel = (id: string) => models.find(m => m.id === id)?.name || id

  if (!open) return null

  return (
    <div
      className="settings-modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose()
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      {showCloseConfirm && (
        <div className="settings-confirm-overlay" onClick={() => setShowCloseConfirm(false)}>
          <div className="settings-confirm-dialog" onClick={e => e.stopPropagation()}>
            <div className="settings-confirm-icon">!</div>
            <div className="settings-confirm-title">未保存的更改</div>
            <div className="settings-confirm-message">LLM 模型配置有未保存的更改，确认关闭吗？</div>
            <div className="settings-confirm-actions">
              <button type="button" className="btn-secondary" onClick={() => setShowCloseConfirm(false)}>取消</button>
              <button
                type="button"
                className="btn-primary"
                style={{ background: '#dc2626' }}
                onClick={() => {
                  setShowCloseConfirm(false)
                  setToast(null)
                  onClose()
                }}
              >
                确认关闭
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="settings-modal">
        {toast && (
          <div className={`settings-toast settings-toast-${toast.type}`} role="status" aria-live="polite">
            <span className="settings-toast-icon">
              {toast.type === 'success' ? '✓' : '✕'}
            </span>
            {toast.message}
          </div>
        )}
        <header className="settings-modal-header">
          <h3 id="settings-modal-title">设置</h3>
          <button
            type="button"
            className="settings-modal-close"
            onClick={handleClose}
            aria-label="关闭设置"
          >
            ×
          </button>
        </header>

        <div className="settings-modal-body">
          <nav className="settings-tabs" role="tablist" aria-label="设置分类">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={activeTab === tab.id}
                aria-controls={`settings-panel-${tab.id}`}
                id={`settings-tab-${tab.id}`}
                className={`settings-tab ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <span className="settings-tab-icon" aria-hidden="true">{tab.icon}</span>
                <span className="settings-tab-label">
                  {tab.label}
                  {tab.id === 'llm-config' && llmDirty && <span className="settings-tab-dirty-dot" aria-label="有未保存更改" />}
                </span>
              </button>
            ))}
          </nav>

          <div className="settings-tab-content">
            {activeTab === 'general' && (
              <section
                role="tabpanel"
                id="settings-panel-general"
                aria-labelledby="settings-tab-general"
                className="settings-section"
              >
                <h4 className="settings-section-title">循环配置</h4>
                <p className="settings-section-hint">
                  每次提问会按设定次数运行「执行 → 审核 → 反思」闭环。
                </p>
                <div className="settings-field">
                  <label htmlFor="cycle-count" className="settings-label">
                    审核 / 反思循环次数
                    <span className="settings-value-pill">{maxCycles}</span>
                  </label>
                  <input
                    id="cycle-count"
                    type="range"
                    min={1}
                    max={5}
                    value={maxCycles}
                    onChange={(e) => onMaxCyclesChange(Number(e.target.value))}
                    className="settings-range"
                  />
                  <div className="settings-range-scale">
                    <span>1</span><span>2</span><span>3</span><span>4</span><span>5</span>
                  </div>
                </div>
              </section>
            )}

            {activeTab === 'models' && (
              <section
                role="tabpanel"
                id="settings-panel-models"
                aria-labelledby="settings-tab-models"
                className="settings-section"
              >
                <h4 className="settings-section-title">执行端 / 审核端</h4>
                <p className="settings-section-hint">
                  两个角色相互独立，可指向同一模型。在「LLM 配置」中管理模型列表。
                </p>
                <div className="settings-field">
                  <label htmlFor="executor-model" className="settings-label">执行端</label>
                  <select
                    id="executor-model"
                    className="settings-select"
                    value={executorModel}
                    onChange={(e) => onExecutorModelChange(e.target.value)}
                  >
                   {/* {models.length === 0 && <option value="">（无可用模型）</option>}*/}
                    <option value="">-请选择-</option>
                    {models.map(m => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <div className="settings-field">
                  <label htmlFor="auditor-model" className="settings-label">审核端</label>
                  <select
                    id="auditor-model"
                    className="settings-select"
                    value={auditorModel}
                    onChange={(e) => onAuditorModelChange(e.target.value)}
                  >
                   {/* {models.length === 0 && <option value="">（无可用模型）</option>}*/}
                    <option value="">-请选择-</option>
                    {models.map(m => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>
              </section>
            )}

            {activeTab === 'llm-config' && (
              <section
                role="tabpanel"
                id="settings-panel-llm-config"
                aria-labelledby="settings-tab-llm-config"
                className="settings-section"
              >
                <h4 className="settings-section-title">LLM 模型配置</h4>
                <p className="settings-section-hint">
                  添加、编辑或删除 OpenAI-compatible 模型。修改后点击「保存模型配置」写入 <code>models.json</code>。
                </p>

                <div className="settings-field">
                  <label className="settings-label">已配置的模型</label>
                  {localModels.length === 0 && (
                    <p className="empty-hint">暂无模型配置</p>
                  )}
                  {localModels.map((m, idx) => {
                    return (
                      <div key={m.id} className="llm-config-card">
                        <div className="llm-config-card-header">
                          <div className="llm-config-card-title">{m.name || m.id}</div>
                          <button
                            type="button"
                            className="llm-config-remove"
                            onClick={() => {
                              setLocalModels(prev => prev.filter(x => x.id !== m.id))
                              setLlmDirty(true)
                            }}
                            aria-label="删除模型"
                          >
                            ×
                          </button>
                        </div>
                        <div className="llm-config-fields">
                          <div className="llm-config-field">
                            <label>名称</label>
                            <input
                              type="text"
                              className="settings-input"
                              value={m.name}
                              onChange={e => {
                                const updated = [...localModels]
                                updated[idx] = { ...updated[idx], name: e.target.value }
                                setLocalModels(updated)
                                setLlmDirty(true)
                              }}
                            />
                          </div>
                          <div className="llm-config-field">
                            <label>ID</label>
                            <input
                              type="text"
                              className="settings-input"
                              value={m.id}
                              onChange={e => {
                                const updated = [...localModels]
                                updated[idx] = { ...updated[idx], id: e.target.value }
                                setLocalModels(updated)
                                setLlmDirty(true)
                              }}
                            />
                          </div>
                          <div className="llm-config-field">
                            <label>Base URL</label>
                            <input
                              type="text"
                              className="settings-input"
                              value={m.baseURL}
                              onChange={e => {
                                const updated = [...localModels]
                                updated[idx] = { ...updated[idx], baseURL: e.target.value }
                                setLocalModels(updated)
                                setLlmDirty(true)
                              }}
                            />
                          </div>
                          <div className="llm-config-field">
                            <label>模型</label>
                            <input
                              type="text"
                              className="settings-input"
                              value={m.model}
                              onChange={e => {
                                const updated = [...localModels]
                                updated[idx] = { ...updated[idx], model: e.target.value }
                                setLocalModels(updated)
                                setLlmDirty(true)
                              }}
                            />
                          </div>
                          <div className="llm-config-field">
                            <label>API Key</label>
                            <div className="llm-config-api-key-row">
                              <input
                                type="password"
                                className="settings-input"
                                value={m.apiKey}
                                placeholder="********"
                                onFocus={e => {
                                  if (e.target.value === '********') {
                                    const updated = [...localModels]
                                    updated[idx] = { ...updated[idx], apiKey: '' }
                                    setLocalModels(updated)
                                    setLlmDirty(true)
                                  }
                                }}
                                onChange={e => {
                                  const updated = [...localModels]
                                  updated[idx] = { ...updated[idx], apiKey: e.target.value }
                                  setLocalModels(updated)
                                  setLlmDirty(true)
                                }}
                              />
                            </div>
                            <p className="settings-field-hint">点击输入框自动清空，留空则不修改。</p>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      const newId = `model_${Date.now()}`
                      const newModel: ModelConfig = {
                        id: newId,
                        name: '新模型',
                        baseURL: 'https://api.openai.com/v1',
                        apiKey: '',
                        model: 'gpt-4o',
                      }
                      setLocalModels(prev => [...prev, newModel])
                      setLlmDirty(true)
                    }}
                    style={{ marginTop: '8px' }}
                  >
                    + 添加模型
                  </button>
                </div>

                <div className="settings-inline-actions" style={{ marginTop: '16px' }}>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={localModels.length === 0 || isSaving || !llmDirty}
                    onClick={() => {
                      setIsSaving(true)
                      onModelsSave(localModels)
                      setLlmDirty(false)
                      setIsSaving(false)
                      showToast('success', '模型配置已保存')
                    }}
                  >
                    {isSaving ? '保存中...' : '保存模型配置'}
                  </button>
                </div>
              </section>
            )}

            {activeTab === 'templates' && (
              <section
                role="tabpanel"
                id="settings-panel-templates"
                aria-labelledby="settings-tab-templates"
                className="settings-section"
              >
                <h4 className="settings-section-title">模版管理</h4>
                <p className="settings-section-hint">
                  模版包含智能体提示词和审核提示词，新建对话时可选择。
                </p>

                {templateFormMode === 'create' || templateFormMode === 'view' ? (
                  <div className="template-form">
                    {templateFormMode === 'view' && (
                      <div className="template-view-hint">内置模版为只读查看</div>
                    )}
                    <div className="form-field">
                      <label className="settings-label">模版名称</label>
                      <input
                        type="text"
                        className="settings-input"
                        value={templateName}
                        onChange={e => setTemplateName(e.target.value)}
                        placeholder="例如：代码审查"
                        readOnly={templateFormMode === 'view'}
                      />
                    </div>
                    <div className="form-field">
                      <label className="settings-label">智能体提示词</label>
                      <p className="settings-field-hint">首次对话时注入到上下文中，后续不再注入。留空则不使用。</p>
                      <textarea
                        className="settings-textarea"
                        rows={4}
                        value={templateAgentPrompt}
                        onChange={e => setTemplateAgentPrompt(e.target.value)}
                        placeholder={'你是一个代码审查专家...'}
                        spellCheck={false}
                        readOnly={templateFormMode === 'view'}
                      />
                    </div>
                    <div className="form-field">
                      <label className="settings-label">审核提示词</label>
                      <p className="settings-field-hint">反思模式中用于审核的提示词，使用 {'{{TEXT}}'} 占位待审核内容。</p>
                      <textarea
                        className="settings-textarea"
                        rows={6}
                        value={templateAuditPrompt}
                        onChange={e => setTemplateAuditPrompt(e.target.value)}
                        placeholder={'审核以下代码：{{TEXT}}'}
                        spellCheck={false}
                        readOnly={templateFormMode === 'view'}
                      />
                    </div>
                    {!isEditing && templateFormMode === 'create' && (
                      <div className="form-field">
                        <label className="toggle-label">
                          <input
                            type="checkbox"
                            checked={templatePersist}
                            onChange={e => setTemplatePersist(e.target.checked)}
                          />
                          <span>持久化保存（重启后保留）</span>
                        </label>
                      </div>
                    )}
                    <div className="settings-inline-actions">
                      <button type="button" className="btn-secondary" onClick={resetTemplateForm}>
                        {templateFormMode === 'view' ? '返回' : '取消'}
                      </button>
                      {templateFormMode === 'create' && (
                        <button type="button" className="btn-primary" onClick={handleTemplateSave} disabled={!templateName.trim()}>
                          {isEditing ? '更新' : '保存'}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => setTemplateFormMode('create')}
                      style={{ marginBottom: '12px' }}
                    >
                      新建模版
                    </button>
                    <div className="template-list">
                      {templates.filter(t => t.builtIn).map(tpl => (
                        <div key={tpl.id} className="template-list-item built-in">
                          <div className="template-list-info">
                            <span className="template-list-name">{tpl.name}</span>
                            <span className="template-badge">内置</span>
                          </div>
                          <div className="template-list-actions">
                            <button type="button" className="btn-sm" onClick={() => handleView(tpl)}>查看</button>
                          </div>
                        </div>
                      ))}
                      {customTemplates.length === 0 && (
                        <p className="empty-hint">暂无自定义模版</p>
                      )}
                      {customTemplates.map(tpl => (
                        <div key={tpl.id} className="template-list-item">
                          <div className="template-list-info">
                            <span className="template-list-name">{tpl.name}</span>
                          </div>
                          <div className="template-list-actions">
                            <button type="button" className="btn-sm" onClick={() => handleEdit(tpl)}>编辑</button>
                            <button type="button" className="btn-sm btn-danger" onClick={() => handleDelete(tpl.id)}>删除</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </section>
            )}
          </div>
        </div>

        <footer className="settings-modal-footer">
          <span className="settings-footer-info">
            {llmDirty && <span className="settings-footer-dirty">LLM 配置有未保存的更改</span>}
          </span>
          <button type="button" className="settings-modal-close-btn" onClick={handleClose}>
            关闭
          </button>
        </footer>
      </div>
    </div>
  )
}
