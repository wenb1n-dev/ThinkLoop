import { useState, useCallback, useEffect, useRef } from 'react'
import { useI18n } from './i18n'
import type { PromptItem } from '../shared/types'

interface PromptToolsProps {
  prompts: PromptItem[]
  onCreate: (name: string, content: string) => void
  onUpdate: (id: string, data: { name?: string; content?: string }) => void
  onDelete: (id: string) => void
}

export default function PromptTools({ prompts, onCreate, onUpdate, onDelete }: PromptToolsProps) {
  const { t } = useI18n()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [editName, setEditName] = useState('')
  const [editContent, setEditContent] = useState('')
  const [copied, setCopied] = useState(false)

  const selected = prompts.find(p => p.id === selectedId) || null
  const filtered = prompts.filter(p =>
    p.name.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const prevLenRef = useRef(0)
  const hasLoadedRef = useRef(false)
  useEffect(() => {
    if (!hasLoadedRef.current) {
      hasLoadedRef.current = true
      prevLenRef.current = prompts.length
      return
    }
    if (prompts.length > prevLenRef.current) {
      const added = prompts[prompts.length - 1]
      setSelectedId(added.id)
      setEditName(added.name)
      setEditContent(added.content)
    }
    prevLenRef.current = prompts.length
  }, [prompts])

  function handleSelect(p: PromptItem) {
    setSelectedId(p.id)
    setEditName(p.name)
    setEditContent(p.content)
    setMenuOpenId(null)
    setRenamingId(null)
  }

  function handleAdd() {
    const name = t('prompts.defaultName', { n: prompts.length + 1 })
    const content = ''
    onCreate(name, content)
  }

  function handleSave() {
    if (!selected || !editName.trim()) return
    if (editName !== selected.name || editContent !== selected.content) {
      onUpdate(selected.id, { name: editName.trim(), content: editContent })
    }
  }

  function handleNameChange(name: string) {
    if (renamingId && name.trim()) {
      onUpdate(renamingId, { name: name.trim() })
    }
    setRenamingId(null)
    setRenameValue('')
  }

  function handleRenameStart(p: PromptItem) {
    setRenamingId(p.id)
    setRenameValue(p.name)
    setMenuOpenId(null)
  }

  function handleCopy() {
    if (!editContent) return
    navigator.clipboard.writeText(editContent).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  }

  return (
    <div className="prompt-tools" onClick={() => setMenuOpenId(null)}>
      <div className="prompt-tools-left" onClick={e => e.stopPropagation()}>
        <div className="prompt-tools-left-header">
          <span className="prompt-tools-left-title">{t('prompts.title')}</span>
          <button className="prompt-tools-add" title={t('prompts.add.title')} onClick={handleAdd}>+</button>
        </div>
        <div className="prompt-tools-search-wrap">
          <input
            className="prompt-tools-search"
            placeholder={t('prompts.search.placeholder')}
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="prompt-tools-list">
          {filtered.length === 0 ? (
            <div className="prompt-tools-empty">{t('prompts.empty')}</div>
          ) : (
            filtered.map(p => (
              <div
                key={p.id}
                className={`prompt-tools-item ${selectedId === p.id ? 'active' : ''}`}
                onClick={() => handleSelect(p)}
              >
                {renamingId === p.id ? (
                  <input
                    className="prompt-tools-item-input"
                    value={renameValue}
                    autoFocus
                    onChange={e => setRenameValue(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') handleNameChange(renameValue)
                      if (e.key === 'Escape') setRenamingId(null)
                    }}
                    onBlur={() => handleNameChange(renameValue)}
                    onClick={e => e.stopPropagation()}
                  />
                ) : (
                  <span className="prompt-tools-item-label">{p.name}</span>
                )}
                <button
                  className="prompt-tools-item-more"
                  onClick={e => {
                    e.stopPropagation()
                    setMenuOpenId(menuOpenId === p.id ? null : p.id)
                  }}
                >⋯</button>
                {menuOpenId === p.id && (
                  <div className="prompt-item-menu">
                    <button className="prompt-item-menu-btn" onClick={() => {
                      onCreate(t('prompts.copyName', { name: p.name }), p.content)
                      setMenuOpenId(null)
                    }}>
                      {t('prompts.menu.copy')}
                    </button>
                    <button
                      className="prompt-item-menu-btn is-danger"
                      onClick={() => {
                        onDelete(p.id)
                        if (selectedId === p.id) {
                          setSelectedId(null)
                          setEditName('')
                          setEditContent('')
                        }
                        setMenuOpenId(null)
                      }}
                    >
                      {t('prompts.menu.delete')}
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
      <div className="prompt-tools-right" onClick={e => e.stopPropagation()}>
        {selected ? (
          <>
            <div className="prompt-tools-right-header">
              <input
                className="prompt-tools-name-input"
                value={editName}
                onChange={e => setEditName(e.target.value)}
              />
              <div className="prompt-tools-right-actions">
                <button className={`prompt-tools-btn ${copied ? 'copied' : ''}`} onClick={handleCopy}>
                  {copied ? t('prompts.copied') : t('prompts.copy')}
                </button>
                <button
                  className="prompt-tools-btn primary"
                  onClick={handleSave}
                  disabled={!editName.trim() || (editName === selected.name && editContent === selected.content)}
                >
                  {t('prompts.save')}
                </button>
              </div>
            </div>
            <textarea
              className="prompt-tools-textarea"
              value={editContent}
              onChange={e => setEditContent(e.target.value)}
              placeholder={t('prompts.editor.placeholder')}
            />
          </>
        ) : (
          <div className="prompt-tools-empty-state">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.3">
              <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
              <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
            </svg>
            <span>{t('prompts.empty.cta')}</span>
          </div>
        )}
      </div>
    </div>
  )
}
