import { useState, useEffect } from 'react'
import { useI18n } from './i18n'
import type { ChatTemplate, ModelConfig } from '../shared/types'

const DEFAULT_TEMPLATE_ID = 'default'

interface NewDialogModalProps {
  open: boolean
  templates: ChatTemplate[]
  models: ModelConfig[]
  defaultExecutorModel: string
  defaultAuditorModel: string
  onConfirm: (opts: {
    templateId?: string
    agentPrompt?: string
    auditPrompt?: string
    reflectionEnabled: boolean
    executorModel?: string
    auditorModel?: string
  }) => void
  onCancel: () => void
}

const modelName = (models: ModelConfig[], id: string) =>
  models.find(m => m.id === id)?.name || id

export default function NewDialogModal({
  open, templates, models,
  defaultExecutorModel, defaultAuditorModel,
  onConfirm, onCancel,
}: NewDialogModalProps) {
  const { t } = useI18n()
  const [selectedTemplateId, setSelectedTemplateId] = useState(DEFAULT_TEMPLATE_ID)
  const [reflectionEnabled, setReflectionEnabled] = useState(true)
  const [executorModel, setExecutorModel] = useState(defaultExecutorModel)
  const [auditorModel, setAuditorModel] = useState(defaultAuditorModel)

  useEffect(() => {
    if (!open) return
    setSelectedTemplateId(DEFAULT_TEMPLATE_ID)
    setReflectionEnabled(true)
    setExecutorModel(defaultExecutorModel)
    setAuditorModel(defaultAuditorModel)
  }, [open, defaultExecutorModel, defaultAuditorModel])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onCancel])

  if (!open) return null

  const selectedTemplate = templates.find(t => t.id === selectedTemplateId)
  const safeTemplate = selectedTemplate ?? templates.find(t => t.id === DEFAULT_TEMPLATE_ID)

  function handleConfirm() {
    onConfirm({
      templateId: safeTemplate?.id,
      agentPrompt: safeTemplate?.agentPrompt,
      auditPrompt: safeTemplate?.auditPrompt,
      reflectionEnabled,
      executorModel: executorModel !== defaultExecutorModel ? executorModel : undefined,
      auditorModel: auditorModel !== defaultAuditorModel ? auditorModel : undefined,
    })
  }

  return (
    <div
      className="modal-overlay"
      onClick={(e) => { if (e.target === e.currentTarget) onCancel() }}
      role="dialog"
      aria-modal="true"
    >
      <div className="new-dialog-modal">
        <header className="modal-header">
          <h3>{t('newDialog.title')}</h3>
          <button type="button" className="modal-close" onClick={onCancel} aria-label={t('newDialog.close')}>×</button>
        </header>

        <div className="modal-body">
          <div className="new-dialog-section">
            <div className="new-dialog-section-header">
              <div className="new-dialog-section-icon template-icon">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
                </svg>
              </div>
              <div>
                <div className="new-dialog-section-title">{t('newDialog.template.title')}</div>
                <div className="new-dialog-section-hint">{t('newDialog.template.hint')}</div>
              </div>
            </div>
            <div className="template-selector">
              {templates.map(tpl => (
                <div
                  key={tpl.id}
                  className={`template-card ${tpl.id === selectedTemplateId ? 'active' : ''}`}
                  onClick={() => setSelectedTemplateId(tpl.id)}
                >
                  <div className="template-card-header">
                    <span className="template-card-name">{tpl.name}</span>
                    {tpl.builtIn && <span className="template-badge">{t('newDialog.template.builtIn')}</span>}
                  </div>
                  <div className="template-card-preview">
                    <div className="template-card-field">
                      <span className="template-card-label">{t('newDialog.template.agentLabel')}</span>
                      {tpl.agentPrompt ? (
                        <span className="template-card-value">{tpl.agentPrompt.slice(0, 60)}{tpl.agentPrompt.length > 60 ? '...' : ''}</span>
                      ) : (
                        <span className="template-card-empty">{t('newDialog.template.empty')}</span>
                      )}
                    </div>
                    <div className="template-card-field">
                      <span className="template-card-label">{t('newDialog.template.auditLabel')}</span>
                      <span className="template-card-value">{tpl.auditPrompt.replace('{{TEXT}}', '...').slice(0, 60)}...</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="new-dialog-section">
            <div className="new-dialog-section-header">
              <div className="new-dialog-section-icon model-icon">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                </svg>
              </div>
              <div>
                <div className="new-dialog-section-title">{t('newDialog.model.title')}</div>
                <div className="new-dialog-section-hint">{t('newDialog.model.hint')}</div>
              </div>
            </div>
            <div className="new-dialog-models">
              <div className="new-dialog-model">
                <span className="new-dialog-model-label" id="new-executor-label">{t('newDialog.model.executor')}</span>
                <select
                  id="new-executor-model"
                  className="settings-select"
                  aria-labelledby="new-executor-label"
                  value={executorModel}
                  onChange={e => setExecutorModel(e.target.value)}
                >
                  <option value="">{t('newDialog.model.useGlobal', { name: defaultExecutorModel ? modelName(models, defaultExecutorModel) : t('newDialog.model.unset') })}</option>
                  {models.map(m => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>
              <div className="new-dialog-model">
                <span className="new-dialog-model-label" id="new-auditor-label">{t('newDialog.model.auditor')}</span>
                <select
                  id="new-auditor-model"
                  className="settings-select"
                  aria-labelledby="new-auditor-label"
                  value={auditorModel}
                  onChange={e => setAuditorModel(e.target.value)}
                >
                  <option value="">{t('newDialog.model.useGlobal', { name: defaultAuditorModel ? modelName(models, defaultAuditorModel) : t('newDialog.model.unset') })}</option>
                  {models.map(m => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="new-dialog-section">
            <div className="new-dialog-section-header">
              <div className="new-dialog-section-icon reflection-icon">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
                </svg>
              </div>
              <div>
                <div className="new-dialog-section-title">{t('newDialog.reflection.title')}</div>
                <div className="new-dialog-section-hint">{t('newDialog.reflection.hint')}</div>
              </div>
            </div>
            <div className="reflection-toggle-card">
              <div className="reflection-toggle-info">
                <div className="reflection-toggle-title">{reflectionEnabled ? t('newDialog.reflection.on') : t('newDialog.reflection.off')}</div>
                <div className="reflection-toggle-hint">{t('newDialog.reflection.cycleHint')}</div>
              </div>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={reflectionEnabled}
                  onChange={e => setReflectionEnabled(e.target.checked)}
                />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>
        </div>

        <footer className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onCancel}>{t('newDialog.cancel')}</button>
          <button type="button" className="btn-primary" onClick={handleConfirm}>{t('newDialog.confirm')}</button>
        </footer>
      </div>
    </div>
  )
}
