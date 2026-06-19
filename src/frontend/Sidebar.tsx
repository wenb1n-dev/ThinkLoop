import { useState, useRef, useEffect, useCallback } from 'react'
import { useI18n } from './i18n'

interface StoredMessage {
  role: 'user' | 'assistant'
  content: string
}

interface SessionItem {
  id: string
  createdAt: number
  name?: string
  pinned?: boolean
  messages: StoredMessage[]
}

interface SidebarProps {
  sessions: SessionItem[]
  activeSessionId: string | null
  onSelect: (id: string) => void
  onClose: (id: string) => void
  onCreate: () => void
  onRename: (id: string, name: string) => void
  onPin: (id: string, pinned: boolean) => void
  onExport: (id: string) => void
  collapsed?: boolean
  onToggleCollapse?: () => void
}

function formatTime(timestamp: number, t: (key: string, vars?: Record<string, string | number>) => string, locale: string): string {
  const date = new Date(timestamp)
  const now = new Date()
  const diff = now.getTime() - date.getTime()

  if (diff < 60000) return t('sidebar.time.justNow')
  if (diff < 3600000) return t('sidebar.time.minutesAgo', { n: Math.floor(diff / 60000) })
  if (diff < 86400000) return t('sidebar.time.hoursAgo', { n: Math.floor(diff / 3600000) })
  if (diff < 604800000) return t('sidebar.time.daysAgo', { n: Math.floor(diff / 86400000) })

  return date.toLocaleDateString(locale === 'zh' ? 'zh-CN' : 'en-US', { month: 'short', day: 'numeric' })
}

function getSessionDisplayName(s: SessionItem, t: (key: string, vars?: Record<string, string | number>) => string, locale: string): string {
  if (s.name) return s.name
  const firstMsg = s.messages.find(m => m.role === 'user')
  if (firstMsg) {
    const cleaned = firstMsg.content.replace(/\n/g, ' ').trim()
    return cleaned.length > 30 ? cleaned.slice(0, 30) + '...' : cleaned
  }
  return formatTime(s.createdAt, t, locale)
}

function getSearchSnippet(messages: StoredMessage[], query: string): string {
  const q = query.toLowerCase()
  for (const m of messages) {
    const idx = m.content.toLowerCase().indexOf(q)
    if (idx !== -1) {
      const start = Math.max(0, idx - 15)
      const end = Math.min(m.content.length, idx + q.length + 35)
      let s = m.content.slice(start, end)
      if (start > 0) s = '...' + s
      if (end < m.content.length) s += '...'
      return s
    }
  }
  return ''
}

export default function Sidebar({ sessions, activeSessionId, onSelect, onClose, onCreate, onRename, onPin, onExport, collapsed, onToggleCollapse }: SidebarProps) {
  const { t, locale } = useI18n()
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null)
  const [renameDialogId, setRenameDialogId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const renameInputRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const searchOverlayRef = useRef<HTMLDivElement>(null)

  const sorted = [...sessions].sort((a, b) => {
    if (a.pinned && !b.pinned) return -1
    if (!a.pinned && b.pinned) return 1
    return b.createdAt - a.createdAt
  })

  const searchResults = sorted.filter(s => {
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    const name = getSessionDisplayName(s, t, locale).toLowerCase()
    const content = s.messages.map(m => m.content).join(' ').toLowerCase()
    return name.includes(q) || content.includes(q)
  })

  useEffect(() => {
    if (searchOpen && searchInputRef.current) {
      searchInputRef.current.focus()
    }
  }, [searchOpen])

  useEffect(() => {
    if (!searchOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setSearchOpen(false); setSearchQuery('') }
    }
    const onClick = (e: MouseEvent) => {
      if (searchOverlayRef.current && !searchOverlayRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
        setSearchQuery('')
      }
    }
    document.addEventListener('keydown', onKey)
    setTimeout(() => document.addEventListener('mousedown', onClick), 0)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onClick)
    }
  }, [searchOpen])

  useEffect(() => {
    if (!menuOpenId) return
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node
      const menuEl = document.querySelector('.sidebar-chat-item-menu')
      if (menuEl && !menuEl.contains(target)) {
        setMenuOpenId(null)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [menuOpenId])

  useEffect(() => {
    if (renameDialogId && renameInputRef.current) {
      renameInputRef.current.focus()
      renameInputRef.current.select()
    }
  }, [renameDialogId])

  const openRenameDialog = useCallback((s: SessionItem) => {
    setRenameDialogId(s.id)
    setRenameValue(getSessionDisplayName(s, t, locale))
    setMenuOpenId(null)
  }, [t, locale])

  const confirmRename = useCallback(() => {
    if (renameDialogId && renameValue.trim()) {
      onRename(renameDialogId, renameValue.trim())
    }
    setRenameDialogId(null)
  }, [renameDialogId, renameValue, onRename])

  const cancelRename = useCallback(() => {
    setRenameDialogId(null)
  }, [])

  return (
    <div className="sidebar-chat">
      <div className="sidebar-chat-header">
        <span className="sidebar-chat-title">{t('sidebar.title')}</span>
        <div className="sidebar-chat-header-actions">
          <button className="sidebar-chat-header-btn" onClick={() => setSearchOpen(true)} title={t('sidebar.search')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8"/>
              <path d="M21 21l-4.35-4.35"/>
            </svg>
          </button>
          <button className="sidebar-chat-header-btn" onClick={onCreate} title={t('sidebar.create')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19"/>
              <line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
          </button>
          <button className="sidebar-chat-header-btn" onClick={onToggleCollapse} title={collapsed ? t('sidebar.expand') : t('sidebar.collapse')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              {collapsed ? (
                <path d="M9 6l6 6-6 6"/>
              ) : (
                <path d="M15 6l-6 6 6 6"/>
              )}
            </svg>
          </button>
        </div>
      </div>

      <div className="sidebar-chat-list">
        {sorted.map((s) => (
          <div
            key={s.id}
            className={`sidebar-chat-item ${s.id === activeSessionId ? 'active' : ''} ${s.pinned ? 'is-pinned' : ''}`}
            onClick={() => onSelect(s.id)}
          >
            <div className="sidebar-chat-item-icon">
              {s.pinned ? (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="none">
                  <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
                </svg>
              ) : (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                </svg>
              )}
            </div>
            <span className="sidebar-chat-item-label">
              {getSessionDisplayName(s, t, locale)}
            </span>
            <button
              className="sidebar-chat-item-more"
              onClick={(e) => { e.stopPropagation(); setMenuOpenId(menuOpenId === s.id ? null : s.id) }}
              title={t('sidebar.menu.more')}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="5" cy="12" r="2"/>
                <circle cx="12" cy="12" r="2"/>
                <circle cx="19" cy="12" r="2"/>
              </svg>
            </button>
            {menuOpenId === s.id && (
              <div className="sidebar-chat-item-menu" onClick={e => e.stopPropagation()}>
                <button
                  className="sidebar-chat-item-menu-btn"
                  onClick={() => openRenameDialog(s)}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                  </svg>
                  {t('sidebar.menu.rename')}
                </button>
                <button
                  className="sidebar-chat-item-menu-btn"
                  onClick={() => { onPin(s.id, !s.pinned); setMenuOpenId(null) }}
                >
                  {s.pinned ? (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="none">
                      <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z"/>
                    </svg>
                  ) : (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z"/>
                    </svg>
                  )}
                  {s.pinned ? t('sidebar.menu.unpin') : t('sidebar.menu.pin')}
                </button>
                <button
                  className="sidebar-chat-item-menu-btn"
                  onClick={() => { onExport(s.id); setMenuOpenId(null) }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                    <polyline points="7 10 12 15 17 10"/>
                    <line x1="12" y1="15" x2="12" y2="3"/>
                  </svg>
                  {t('sidebar.menu.export')}
                </button>
                <button
                  className="sidebar-chat-item-menu-btn is-danger"
                  onClick={() => { onClose(s.id); setMenuOpenId(null) }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="3 6 5 6 21 6"/>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                  </svg>
                  {t('sidebar.menu.delete')}
                </button>
              </div>
            )}
          </div>
        ))}
        {sessions.length === 0 && (
          <div className="sidebar-chat-empty">{t('sidebar.empty')}</div>
        )}
      </div>

      {renameDialogId && (
        <div className="rename-dialog-overlay" ref={dialogRef} onClick={cancelRename}>
          <div className="rename-dialog" onClick={e => e.stopPropagation()}>
            <div className="rename-dialog-title">{t('sidebar.rename.title')}</div>
            <input
              ref={renameInputRef}
              className="rename-dialog-input"
              value={renameValue}
              onChange={e => setRenameValue(e.target.value)}
              onKeyDown={e => { if (e.nativeEvent.isComposing) return; if (e.key === 'Enter') confirmRename(); if (e.key === 'Escape') cancelRename() }}
              placeholder={t('sidebar.rename.placeholder')}
            />
            <div className="rename-dialog-actions">
              <button className="rename-dialog-btn cancel" onClick={cancelRename}>{t('sidebar.rename.cancel')}</button>
              <button className="rename-dialog-btn confirm" onClick={confirmRename} disabled={!renameValue.trim()}>{t('sidebar.rename.confirm')}</button>
            </div>
          </div>
        </div>
      )}

      {searchOpen && (
        <div className="search-modal-overlay" onClick={() => { setSearchOpen(false); setSearchQuery('') }}>
          <div className="search-modal" ref={searchOverlayRef} onClick={e => e.stopPropagation()}>
            <div className="search-modal-header">
              <svg className="search-modal-mag" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
                <path d="M11.5 11.5l3 3M7 12.5a5.5 5.5 0 100-11 5.5 5.5 0 000 11z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              <input
                ref={searchInputRef}
                className="search-modal-input"
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={t('sidebar.search.placeholder')}
              />
              {searchQuery && (
                <button type="button" className="search-modal-clear" onClick={() => setSearchQuery('')} aria-label={t('sidebar.search.clear')}>
                  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                    <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                  </svg>
                </button>
              )}
            </div>
            <div className="search-modal-results">
              {searchResults.length === 0 ? (
                <div className="search-modal-empty">
                  {searchQuery.trim() ? t('sidebar.search.empty') : t('sidebar.search.hint')}
                </div>
              ) : (
                searchResults.map(s => (
                  <div
                    key={s.id}
                    className="search-modal-result"
                    onClick={() => { onSelect(s.id); setSearchOpen(false); setSearchQuery('') }}
                  >
                    <div className="search-modal-result-name">{getSessionDisplayName(s, t, locale)}</div>
                    {searchQuery.trim() && (
                      <div className="search-modal-result-snippet">{getSearchSnippet(s.messages, searchQuery)}</div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}