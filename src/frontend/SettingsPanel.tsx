import { useState, useEffect, useCallback, useRef } from 'react'
import { useI18n } from './i18n'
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

export default function SettingsPanel({
  open, onClose,
  maxCycles, onMaxCyclesChange,
  executorModel, auditorModel, executorModelName, auditorModelName,
  onExecutorModelChange, onAuditorModelChange,
  onExecutorModelNameChange, onAuditorModelNameChange,
  templates, onTemplateCreate, onTemplateUpdate, onTemplateDelete,
  models, onModelsSave,
}: SettingsPanelProps) {
  const { t } = useI18n()
  const [activeTab, setActiveTab] = useState<TabId>('general')
  const [templateFormMode, setTemplateFormMode] = useState<'idle' | 'create' | 'view'>('idle')
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null)
  const [templateName, setTemplateName] = useState('')
  const [templateAgentPrompt, setTemplateAgentPrompt] = useState('')
  const [templateAuditPrompt, setTemplateAuditPrompt] = useState('')
  const [templatePersist, setTemplatePersist] = useState(true)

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
    if (confirm(t('settings.templates.deleteConfirm'))) {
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
            <div className="settings-confirm-title">{t('settings.unsaved.title')}</div>
            <div className="settings-confirm-message">{t('settings.unsaved.message')}</div>
            <div className="settings-confirm-actions">
              <button type="button" className="btn-secondary" onClick={() => setShowCloseConfirm(false)}>{t('settings.unsaved.cancel')}</button>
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
                {t('settings.unsaved.confirm')}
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
          <h3 id="settings-modal-title">{t('settings.title')}</h3>
          <button
            type="button"
            className="settings-modal-close"
            onClick={handleClose}
            aria-label={t('settings.close.aria')}
          >
            ×
          </button>
        </header>

        <div className="settings-modal-body">
          <nav className="settings-tabs" role="tablist" aria-label={t('settings.tabs.aria')}>
            {[
              { id: 'general' as TabId, label: t('settings.tab.general') },
              { id: 'models' as TabId, label: t('settings.tab.models') },
              { id: 'llm-config' as TabId, label: t('settings.tab.llm') },
              { id: 'templates' as TabId, label: t('settings.tab.templates') },
            ].map((tab) => (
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
                <span className="settings-tab-label">
                  {tab.label}
                  {tab.id === 'llm-config' && llmDirty && <span className="settings-tab-dirty-dot" aria-label={t('settings.dirty.aria')} />}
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
                <h4 className="settings-section-title">{t('settings.general.title')}</h4>
                <p className="settings-section-hint">
                  {t('settings.general.hint')}
                </p>
                <div className="settings-field">
                  <label htmlFor="cycle-count" className="settings-label">
                    {t('settings.general.cycles')}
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
                <h4 className="settings-section-title">{t('settings.models.title')}</h4>
                <p className="settings-section-hint">
                  {t('settings.models.hint')}
                </p>
                <div className="settings-field">
                  <label htmlFor="executor-model" className="settings-label">{t('settings.models.executor')}</label>
                  <select
                    id="executor-model"
                    className="settings-select"
                    value={executorModel}
                    onChange={(e) => onExecutorModelChange(e.target.value)}
                  >
                    <option value="">{t('settings.models.placeholder')}</option>
                    {models.map(m => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <div className="settings-field">
                  <label htmlFor="auditor-model" className="settings-label">{t('settings.models.auditor')}</label>
                  <select
                    id="auditor-model"
                    className="settings-select"
                    value={auditorModel}
                    onChange={(e) => onAuditorModelChange(e.target.value)}
                  >
                    <option value="">{t('settings.models.placeholder')}</option>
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
                <h4 className="settings-section-title">{t('settings.llm.title')}</h4>
                <p className="settings-section-hint">
                  {t('settings.llm.hint')}
                </p>

                <div className="settings-field">
                  <label className="settings-label">{t('settings.llm.configured')}</label>
                  {localModels.length === 0 && (
                    <p className="empty-hint">{t('settings.llm.empty')}</p>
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
                            aria-label={t('settings.llm.delete.aria')}
                          >
                            ×
                          </button>
                        </div>
                        <div className="llm-config-fields">
                          <div className="llm-config-field">
                            <label>{t('settings.llm.field.name')}</label>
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
                            <label>{t('settings.llm.field.id')}</label>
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
                            <label>{t('settings.llm.field.baseUrl')}</label>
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
                            <label>{t('settings.llm.field.model')}</label>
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
                            <label>{t('settings.llm.field.apiKey')}</label>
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
                            <p className="settings-field-hint">{t('settings.llm.apiKey.hint')}</p>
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
                        name: t('settings.llm.newModelDefaultName'),
                        baseURL: 'https://api.openai.com/v1',
                        apiKey: '',
                        model: 'gpt-4o',
                      }
                      setLocalModels(prev => [...prev, newModel])
                      setLlmDirty(true)
                    }}
                    style={{ marginTop: '8px' }}
                  >
                    {t('settings.llm.add')}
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
                      showToast('success', t('settings.llm.savedToast'))
                    }}
                  >
                    {isSaving ? t('settings.llm.saving') : t('settings.llm.save')}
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
                <h4 className="settings-section-title">{t('settings.templates.title')}</h4>
                <p className="settings-section-hint">
                  {t('settings.templates.hint')}
                </p>

                {templateFormMode === 'create' || templateFormMode === 'view' ? (
                  <div className="template-form">
                    {templateFormMode === 'view' && (
                      <div className="template-view-hint">{t('settings.templates.viewHint')}</div>
                    )}
                    <div className="form-field">
                      <label className="settings-label">{t('settings.templates.field.name')}</label>
                      <input
                        type="text"
                        className="settings-input"
                        value={templateName}
                        onChange={e => setTemplateName(e.target.value)}
                        placeholder={t('settings.templates.field.namePlaceholder')}
                        readOnly={templateFormMode === 'view'}
                      />
                    </div>
                    <div className="form-field">
                      <label className="settings-label">{t('settings.templates.field.agent')}</label>
                      <p className="settings-field-hint">{t('settings.templates.field.agentHint')}</p>
                      <textarea
                        className="settings-textarea"
                        rows={4}
                        value={templateAgentPrompt}
                        onChange={e => setTemplateAgentPrompt(e.target.value)}
                        placeholder={t('settings.templates.field.agentPlaceholder')}
                        spellCheck={false}
                        readOnly={templateFormMode === 'view'}
                      />
                    </div>
                    <div className="form-field">
                      <label className="settings-label">{t('settings.templates.field.audit')}</label>
                      <p className="settings-field-hint">{t('settings.templates.field.auditHint')}</p>
                      <textarea
                        className="settings-textarea"
                        rows={6}
                        value={templateAuditPrompt}
                        onChange={e => setTemplateAuditPrompt(e.target.value)}
                        placeholder={t('settings.templates.field.auditPlaceholder')}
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
                          <span>{t('settings.templates.persist')}</span>
                        </label>
                      </div>
                    )}
                    <div className="settings-inline-actions">
                      <button type="button" className="btn-secondary" onClick={resetTemplateForm}>
                        {templateFormMode === 'view' ? t('settings.templates.back') : t('settings.templates.cancel')}
                      </button>
                      {templateFormMode === 'create' && (
                        <button type="button" className="btn-primary" onClick={handleTemplateSave} disabled={!templateName.trim()}>
                          {isEditing ? t('settings.templates.update') : t('settings.templates.save')}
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
                      {t('settings.templates.create')}
                    </button>
                    <div className="template-list">
                      {templates.filter(t => t.builtIn).map(tpl => (
                        <div key={tpl.id} className="template-list-item built-in">
                          <div className="template-list-info">
                            <span className="template-list-name">{tpl.name}</span>
                            <span className="template-badge">{t('settings.templates.builtInBadge')}</span>
                          </div>
                          <div className="template-list-actions">
                            <button type="button" className="btn-sm" onClick={() => handleView(tpl)}>{t('settings.templates.view')}</button>
                          </div>
                        </div>
                      ))}
                      {customTemplates.length === 0 && (
                        <p className="empty-hint">{t('settings.templates.empty')}</p>
                      )}
                      {customTemplates.map(tpl => (
                        <div key={tpl.id} className="template-list-item">
                          <div className="template-list-info">
                            <span className="template-list-name">{tpl.name}</span>
                          </div>
                          <div className="template-list-actions">
                            <button type="button" className="btn-sm" onClick={() => handleEdit(tpl)}>{t('settings.templates.edit')}</button>
                            <button type="button" className="btn-sm btn-danger" onClick={() => handleDelete(tpl.id)}>{t('settings.templates.delete')}</button>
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
            {llmDirty && <span className="settings-footer-dirty">{t('settings.footer.dirty')}</span>}
          </span>
          <button type="button" className="settings-modal-close-btn" onClick={handleClose}>
            {t('settings.footer.close')}
          </button>
        </footer>
      </div>
    </div>
  )
}
