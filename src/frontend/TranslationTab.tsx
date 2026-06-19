import { useState, useRef, useCallback, useEffect } from 'react'
import { useI18n } from './i18n'
import { encrypt, decrypt, resetKey } from './crypto-storage'

interface TranslateConfig {
  baseURL: string
  apiKey: string
  model: string
}

const CONFIG_KEY = 'translate-config'

let defaultConfig: TranslateConfig | null = null
let configPromise: Promise<TranslateConfig> | null = null

function fetchDefaultConfig(): Promise<TranslateConfig> {
  if (configPromise) return configPromise
  configPromise = fetch('/api/translate-config').then(res => {
    if (!res.ok) throw new Error('Failed to fetch config')
    return res.json() as Promise<TranslateConfig>
  }).catch(() => ({
    baseURL: 'https://api.openai.com/v1',
    apiKey: '',
    model: 'gpt-4o',
  }))
  return configPromise
}

async function loadConfig(): Promise<TranslateConfig> {
  if (!defaultConfig) {
    defaultConfig = await fetchDefaultConfig()
  }
  try {
    const data = localStorage.getItem(CONFIG_KEY)
    if (!data) return defaultConfig
    const parsed = JSON.parse(data)
    if (parsed._enc) {
      const apiKey = await decrypt(parsed._enc) ?? ''
      const { _enc, ...rest } = parsed
      return { ...defaultConfig, ...rest, apiKey }
    }
    return { ...defaultConfig, ...parsed }
  } catch {
    return defaultConfig
  }
}

async function saveConfig(config: TranslateConfig) {
  const { apiKey, ...rest } = config
  const payload: Record<string, unknown> = { ...rest }
  if (apiKey) {
    const enc = await encrypt(apiKey)
    if (enc) payload._enc = enc
  } else {
    await resetKey().catch(() => {})
  }
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(payload))
  } catch {
    // ignore
  }
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export default function TranslationTab() {
  const { t } = useI18n()
  const [mode, setMode] = useState<'text' | 'image'>('text')
  const [sourceText, setSourceText] = useState('')
  const [sourceLang, setSourceLang] = useState<'auto' | 'zh' | 'en'>('auto')
  const [targetLang, setTargetLang] = useState<'zh' | 'en'>('zh')
  const [result, setResult] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [config, setConfig] = useState<TranslateConfig>({ baseURL: '', apiKey: '', model: '' })
  const [configReady, setConfigReady] = useState(false)
  const [showConfig, setShowConfig] = useState(false)
  const [image, setImage] = useState<{ file: File; preview: string } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textFileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    loadConfig().then(c => {
      setConfig(c)
      setConfigReady(true)
    })
  }, [])

  useEffect(() => {
    if (configReady) saveConfig(config)
  }, [config, configReady])

  useEffect(() => {
    return () => {
      if (image) URL.revokeObjectURL(image.preview)
    }
  }, [image])

  const handleImageSelect = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) return
    if (image) URL.revokeObjectURL(image.preview)
    const preview = URL.createObjectURL(file)
    setImage({ file, preview })
    setResult('')
    setError('')
  }, [image])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    const file = e.dataTransfer.files[0]
    if (file) handleImageSelect(file)
  }, [handleImageSelect])

  const handleImagePaste = useCallback((e: ClipboardEvent) => {
    if (mode !== 'image') return
    for (const item of Array.from(e.clipboardData?.items || [])) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) { handleImageSelect(file); break }
      }
    }
  }, [mode, handleImageSelect])

  useEffect(() => {
    document.addEventListener('paste', handleImagePaste)
    return () => document.removeEventListener('paste', handleImagePaste)
  }, [handleImagePaste])

  const removeImage = useCallback(() => {
    if (image) URL.revokeObjectURL(image.preview)
    setImage(null)
    setResult('')
    setError('')
  }, [image])

  const handleFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) handleImageSelect(file)
  }, [handleImageSelect])

  const handleTextFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      setSourceText(reader.result as string)
      setResult('')
      setError('')
    }
    reader.onerror = () => setError('Failed to read file')
    reader.readAsText(file)
  }, [])

  const translateText = useCallback(async () => {
    if (!sourceText.trim()) return
    setLoading(true)
    setError('')
    setResult('')

    const langMap: Record<string, string> = { zh: 'Chinese', en: 'English' }
    const source = sourceLang === 'auto' ? '' : ` from ${langMap[sourceLang]}`
    const target = langMap[targetLang]
    const systemPrompt = `You are a professional translator. Translate the following text${source} to ${target}. Only output the translation, without any additional explanation or notes.`

    try {
      const resp = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseURL: config.baseURL,
          apiKey: config.apiKey,
          model: config.model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: sourceText },
          ],
        }),
      })
      if (!resp.ok) {
        const errBody = await resp.json().catch(() => ({}))
        throw new Error(errBody.error || `API Error ${resp.status}`)
      }
      const data = await resp.json()
      setResult(data.choices?.[0]?.message?.content || '')
    } catch (err: any) {
      setError(err.message || 'Translation failed')
    } finally {
      setLoading(false)
    }
  }, [sourceText, sourceLang, targetLang, config])

  const translateImage = useCallback(async () => {
    if (!image) return
    setLoading(true)
    setError('')
    setResult('')

    const langMap: Record<string, string> = { zh: 'Chinese', en: 'English' }
    const target = langMap[targetLang]
    const source = sourceLang === 'auto' ? '' : ` from ${langMap[sourceLang]}`
    const userPrompt = `Extract and translate any text visible in this image${source} to ${target}. If there is no readable text, describe the image content in ${target}.`

    try {
      const base64 = await fileToBase64(image.file)
      const resp = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseURL: config.baseURL,
          apiKey: config.apiKey,
          model: config.model,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: userPrompt },
                { type: 'image_url', image_url: { url: base64 } },
              ],
            },
          ],
        }),
      })
      if (!resp.ok) {
        const errBody = await resp.json().catch(() => ({}))
        throw new Error(errBody.error || `API Error ${resp.status}`)
      }
      const data = await resp.json()
      setResult(data.choices?.[0]?.message?.content || '')
    } catch (err: any) {
      setError(err.message || 'Translation failed')
    } finally {
      setLoading(false)
    }
  }, [image, sourceLang, targetLang, config])

  const handleTranslate = useCallback(() => {
    if (mode === 'text') translateText()
    else translateImage()
  }, [mode, translateText, translateImage])

  const handleCopy = useCallback(async () => {
    if (!result) return
    try {
      await navigator.clipboard.writeText(result)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {}
  }, [result])

  const canTranslate = mode === 'text' ? sourceText.trim().length > 0 : image !== null

  const renderSourcePanel = () => (
    <div className="translate-panel">
      <div className="translate-panel-header">
        {t('translate.source.title')}
        <div className="translate-sub-tabs">
          <button className={`translate-sub-tab ${mode === 'text' ? 'active' : ''}`} onClick={() => { setMode('text'); setResult(''); setError('') }}>
            {t('translate.mode.text')}
          </button>
          <button className={`translate-sub-tab ${mode === 'image' ? 'active' : ''}`} onClick={() => { setMode('image'); setResult(''); setError('') }}>
            {t('translate.mode.image')}
          </button>
        </div>
      </div>
      <div className="translate-panel-body">
        {mode === 'text' ? (
          <div className="translate-textarea-wrap">
            <textarea
              className="translate-textarea"
              value={sourceText}
              onChange={e => { setSourceText(e.target.value); setResult(''); setError('') }}
              placeholder={t('translate.input.placeholder')}
            />
            {sourceText && (
              <button className="translate-textarea-clear" onClick={() => { setSourceText(''); setResult(''); setError('') }} title={t('translate.clear.title')}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"/>
                  <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            )}
          </div>
        ) : (
          <div
            className={`translate-dropzone ${image ? 'has-image' : ''}`}
            onDragOver={e => { e.preventDefault(); e.stopPropagation() }}
            onDrop={handleDrop}
            onClick={() => !image && fileInputRef.current?.click()}
            tabIndex={0}
            onKeyDown={e => { if (!image && (e.key === 'Enter' || e.key === ' ')) fileInputRef.current?.click() }}
          >
            {image ? (
              <div className="translate-image-preview-wrap">
                <img src={image.preview} alt="Uploaded" />
                <button className="translate-image-remove" onClick={(e) => { e.stopPropagation(); removeImage() }} aria-label={t('translate.image.removeAria')}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
                <button className="translate-image-replace" onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click() }}>
                  {t('translate.image.replace')}
                </button>
              </div>
            ) : (
              <div className="translate-dropzone-placeholder">
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="translate-dropzone-icon">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                  <circle cx="8.5" cy="8.5" r="1.5"/>
                  <polyline points="21 15 16 10 5 21"/>
                </svg>
                <p className="translate-dropzone-text">{t('translate.dropzone.text')}</p>
                <p className="translate-dropzone-hint">{t('translate.dropzone.hint')}</p>
              </div>
            )}
            <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }} onChange={handleFileUpload} />
          </div>
        )}
      </div>
      {mode === 'text' && (
        <div className="translate-panel-footer">
          <button className="translate-tool-btn" onClick={() => textFileInputRef.current?.click()}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="17 8 12 3 7 8"/>
              <line x1="12" y1="3" x2="12" y2="15"/>
            </svg>
            {t('translate.upload')}
          </button>
          <input ref={textFileInputRef} type="file" accept=".txt,.md,.json,.html,.htm,.xml,.csv,.srt,.sub" style={{ display: 'none' }} onChange={handleTextFileUpload} />
          {sourceText && <span className="translate-text-count">{t('translate.charCount', { n: sourceText.length })}</span>}
        </div>
      )}
      {mode === 'image' && image && (
        <div className="translate-panel-footer">
          <span className="translate-text-count">{image.file.name}</span>
        </div>
      )}
    </div>
  )

  const renderResultPanel = () => (
    <div className="translate-panel">
      <div className="translate-panel-header">
        {t('translate.result.title')}
        <div className="translate-panel-header-right">
          {result && <span className="translate-result-lang-badge">{t(`translate.lang.${targetLang}`)}</span>}
          {result && (
            <button className="translate-tool-btn translate-copy-header-btn" onClick={handleCopy} title={t('translate.result.copyTitle')}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
              </svg>
            </button>
          )}
        </div>
      </div>
      <div className="translate-panel-body">
        {loading ? (
          <div className="translate-panel-loading">
            <span className="translate-btn-spinner" />
            <span>{t('translate.result.loading')}</span>
          </div>
        ) : result ? (
          <div className="translate-result-content">
            {result}
          </div>
        ) : error ? (
          <div className="translate-panel-error">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            <span>{error}</span>
          </div>
        ) : (
          <div className="translate-panel-empty">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="translate-empty-icon">
              <circle cx="12" cy="12" r="10"/>
              <line x1="2" y1="12" x2="22" y2="12"/>
              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
            </svg>
            <p className="translate-empty-text">{t('translate.result.empty')}</p>
          </div>
        )}
      </div>
      {result && (
        <div className="translate-panel-footer">
          <button className="translate-tool-btn" onClick={handleCopy}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
            </svg>
            {copied ? t('translate.result.copied') : t('translate.result.copy')}
          </button>
        </div>
      )}
    </div>
  )

  return (
    <div className="translate-container">
      <div className="translate-topbar">
        <div className="translate-lang-row">
          <select value={sourceLang} onChange={e => setSourceLang(e.target.value as any)} className="translate-select">
            <option value="auto">{t('translate.lang.auto')}</option>
            <option value="zh">{t('translate.lang.zh')}</option>
            <option value="en">{t('translate.lang.en')}</option>
          </select>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="translate-arrow-icon">
            <line x1="5" y1="12" x2="19" y2="12"/>
            <polyline points="12 5 19 12 12 19"/>
          </svg>
          <select value={targetLang} onChange={e => setTargetLang(e.target.value as any)} className="translate-select">
            <option value="zh">{t('translate.lang.zh')}</option>
            <option value="en">{t('translate.lang.en')}</option>
          </select>
        </div>
        <div className="translate-topbar-actions">
          <button className={`translate-config-btn ${showConfig ? 'is-open' : ''}`} onClick={() => setShowConfig(!showConfig)} title={t('translate.config.title')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3"/>
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
            </svg>
          </button>
        </div>
      </div>

      {showConfig && (
        <div className="translate-config-panel">
          <div className="translate-config-field">
            <label className="translate-config-label">{t('translate.config.baseUrl')}</label>
            <input className="translate-config-input" value={config.baseURL} onChange={e => setConfig(c => ({ ...c, baseURL: e.target.value }))} placeholder="https://api.openai.com/v1" />
          </div>
          <div className="translate-config-field">
            <label className="translate-config-label">{t('translate.config.apiKey')}</label>
            <input className="translate-config-input" type="password" value={config.apiKey} onChange={e => setConfig(c => ({ ...c, apiKey: e.target.value }))} placeholder="sk-..." />
          </div>
          <div className="translate-config-field">
            <label className="translate-config-label">{t('translate.config.model')}</label>
            <input className="translate-config-input" value={config.model} onChange={e => setConfig(c => ({ ...c, model: e.target.value }))} placeholder="gpt-4o" />
          </div>
        </div>
      )}

      <div className="translate-body">
        {renderSourcePanel()}
        <div className="translate-body-divider">
          <button
            className="translate-go-btn"
            onClick={handleTranslate}
            disabled={!canTranslate || loading || !configReady}
            title={t('translate.go.title')}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/>
              <line x1="2" y1="12" x2="22" y2="12"/>
              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
            </svg>
          </button>
        </div>
        {renderResultPanel()}
      </div>
    </div>
  )
}
