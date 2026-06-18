import { useState, useEffect } from 'react'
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
          <h3>新建对话</h3>
          <button type="button" className="modal-close" onClick={onCancel} aria-label="取消">×</button>
        </header>

        <div className="modal-body">
          <div className="new-dialog-section">
            <div className="new-dialog-section-header">
              <div className="new-dialog-section-icon template-icon">📋</div>
              <div>
                <div className="new-dialog-section-title">选择模版</div>
                <div className="new-dialog-section-hint">选择对话使用的提示词模版</div>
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
                    {tpl.builtIn && <span className="template-badge">内置</span>}
                  </div>
                  <div className="template-card-preview">
                    <div className="template-card-field">
                      <span className="template-card-label">智能体提示词：</span>
                      {tpl.agentPrompt ? (
                        <span className="template-card-value">{tpl.agentPrompt.slice(0, 60)}{tpl.agentPrompt.length > 60 ? '...' : ''}</span>
                      ) : (
                        <span className="template-card-empty">（空）</span>
                      )}
                    </div>
                    <div className="template-card-field">
                      <span className="template-card-label">审核提示词：</span>
                      <span className="template-card-value">{tpl.auditPrompt.replace('{{TEXT}}', '...').slice(0, 60)}...</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="new-dialog-section">
            <div className="new-dialog-section-header">
              <div className="new-dialog-section-icon model-icon">⚙</div>
              <div>
                <div className="new-dialog-section-title">模型选择</div>
                <div className="new-dialog-section-hint">默认使用设置中配置的模型，也可为当前对话单独指定</div>
              </div>
            </div>
            <div className="new-dialog-models">
              <div className="new-dialog-model">
                <span className="new-dialog-model-label" id="new-executor-label">执行端</span>
                <select
                  id="new-executor-model"
                  className="settings-select"
                  aria-labelledby="new-executor-label"
                  value={executorModel}
                  onChange={e => setExecutorModel(e.target.value)}
                >
                  <option value="">（使用全局设置：{defaultExecutorModel ? modelName(models, defaultExecutorModel) : '未配置'}）</option>
                  {models.map(m => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>
              <div className="new-dialog-model">
                <span className="new-dialog-model-label" id="new-auditor-label">审核端</span>
                <select
                  id="new-auditor-model"
                  className="settings-select"
                  aria-labelledby="new-auditor-label"
                  value={auditorModel}
                  onChange={e => setAuditorModel(e.target.value)}
                >
                  <option value="">（使用全局设置：{defaultAuditorModel ? modelName(models, defaultAuditorModel) : '未配置'}）</option>
                  {models.map(m => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="new-dialog-section">
            <div className="new-dialog-section-header">
              <div className="new-dialog-section-icon reflection-icon">🔄</div>
              <div>
                <div className="new-dialog-section-title">反思模式</div>
                <div className="new-dialog-section-hint">启用后，系统会对回答进行审核并循环反思改进</div>
              </div>
            </div>
            <div className="reflection-toggle-card">
              <div className="reflection-toggle-info">
                <div className="reflection-toggle-title">{reflectionEnabled ? '已启用' : '已关闭'}</div>
                <div className="reflection-toggle-hint">每次回答将经过「执行 → 审核 → 反思」闭环</div>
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
          <button type="button" className="btn-secondary" onClick={onCancel}>取消</button>
          <button type="button" className="btn-primary" onClick={handleConfirm}>确认创建</button>
        </footer>
      </div>
    </div>
  )
}
