import { useState, useEffect } from 'react'
import type { ChatTemplate } from '../shared/types'

interface TemplateManagerProps {
  open: boolean
  templates: ChatTemplate[]
  onCreate: (data: { name: string; agentPrompt: string; auditPrompt: string; persist: boolean }) => void
  onUpdate: (id: string, data: { name?: string; agentPrompt?: string; auditPrompt?: string }) => void
  onDelete: (id: string) => void
  onClose: () => void
}

export default function TemplateManager({ open, templates, onCreate, onUpdate, onDelete, onClose }: TemplateManagerProps) {
  const [mode, setMode] = useState<'list' | 'create'>('list')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [agentPrompt, setAgentPrompt] = useState('')
  const [auditPrompt, setAuditPrompt] = useState('')
  const [persist, setPersist] = useState(true)

  const isEditing = editingId !== null

  useEffect(() => {
    if (!open) return
    setMode('list')
    setEditingId(null)
    setName('')
    setAgentPrompt('')
    setAuditPrompt('')
    setPersist(true)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (mode === 'create') setMode('list')
        else onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, mode, onClose])

  if (!open) return null

  function handleSave() {
    if (!name.trim()) return
    if (isEditing) {
      onUpdate(editingId, {
        name: name.trim(),
        agentPrompt: agentPrompt.trim(),
        auditPrompt: auditPrompt.trim() || '请审核以下内容：{{TEXT}}',
      })
    } else {
      onCreate({
        name: name.trim(),
        agentPrompt: agentPrompt.trim(),
        auditPrompt: auditPrompt.trim() || '请审核以下内容：{{TEXT}}',
        persist,
      })
    }
    setMode('list')
    setEditingId(null)
    setName('')
    setAgentPrompt('')
    setAuditPrompt('')
  }

  function handleDelete(id: string) {
    if (confirm('确认删除此模版？')) {
      onDelete(id)
    }
  }

  const customTemplates = templates.filter(t => !t.builtIn)

  return (
    <div
      className="modal-overlay"
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
      role="dialog"
      aria-modal="true"
    >
      <div className="template-manager-modal">
        <header className="modal-header">
          <h3>{mode === 'create' ? (isEditing ? '编辑模版' : '新建模版') : '管理模版'}</h3>
          <button type="button" className="modal-close" onClick={onClose} aria-label="关闭">×</button>
        </header>

        <div className="modal-body">
          {mode === 'create' ? (
            <div className="template-form">
              <div className="form-field">
                <label className="form-label">模版名称</label>
                <input
                  type="text"
                  className="form-input"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="例如：代码审查"
                />
              </div>
              <div className="form-field">
                <label className="form-label">智能体提示词</label>
                <p className="form-hint">首次对话时注入到上下文中，后续不再注入。留空则不使用。</p>
                <textarea
                  className="form-textarea"
                  rows={4}
                  value={agentPrompt}
                  onChange={e => setAgentPrompt(e.target.value)}
                  placeholder="你是一个代码审查专家..."
                  spellCheck={false}
                />
              </div>
              <div className="form-field">
                <label className="form-label">审核提示词</label>
                <p className="form-hint">反思模式中用于审核的提示词，使用 {'{{TEXT}}'} 占位待审核内容。</p>
                <textarea
                  className="form-textarea"
                  rows={6}
                  value={auditPrompt}
                  onChange={e => setAuditPrompt(e.target.value)}
                  placeholder={'审核以下代码：{{TEXT}}'}
                  spellCheck={false}
                />
              </div>
              <div className="form-field">
                <label className="toggle-label">
                  <input
                    type="checkbox"
                    checked={persist}
                    onChange={e => setPersist(e.target.checked)}
                  />
                  <span>持久化保存（重启后保留）</span>
                </label>
              </div>
            </div>
          ) : (
            <div className="template-list">
              {templates.filter(t => t.builtIn).map(tpl => (
                <div key={tpl.id} className="template-list-item built-in">
                  <div className="template-list-info">
                    <span className="template-list-name">{tpl.name}</span>
                    <span className="template-badge">内置</span>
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
                    <button
                      type="button"
                      className="btn-sm"
                      onClick={() => {
                        setEditingId(tpl.id)
                        setName(tpl.name)
                        setAgentPrompt(tpl.agentPrompt)
                        setAuditPrompt(tpl.auditPrompt)
                        setMode('create')
                      }}
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      className="btn-sm btn-danger"
                      onClick={() => handleDelete(tpl.id)}
                    >
                      删除
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <footer className="modal-footer">
          {mode === 'create' ? (
            <>
              <button type="button" className="btn-secondary" onClick={() => { setMode('list'); setEditingId(null) }}>返回</button>
              <button type="button" className="btn-primary" onClick={handleSave} disabled={!name.trim()}>{isEditing ? '更新' : '保存'}</button>
            </>
          ) : (
            <>
              <button type="button" className="btn-secondary" onClick={onClose}>关闭</button>
              <button type="button" className="btn-primary" onClick={() => setMode('create')}>新建模版</button>
            </>
          )}
        </footer>
      </div>
    </div>
  )
}
