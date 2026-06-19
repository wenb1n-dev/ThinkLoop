import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type Locale = 'zh' | 'en'

const STORAGE_KEY = 'app-locale'

type Dict = Record<string, string>

const zh: Dict = {
  // tabs / status
  'tab.chat': '对话',
  'tab.translate': '翻译',
  'tab.prompts': '提示词',
  'status.connected': 'WebSocket: 已连接',
  'status.connecting': 'WebSocket: 连接中…',
  'status.disconnected': 'WebSocket: 已断开',

  // sidebar
  'sidebar.title': '对话',
  'sidebar.search': '搜索对话',
  'sidebar.create': '新建对话',
  'sidebar.collapse': '收起面板',
  'sidebar.expand': '展开面板',
  'sidebar.empty': '暂无对话记录',
  'sidebar.menu.more': '更多',
  'sidebar.menu.rename': '重命名',
  'sidebar.menu.pin': '置顶',
  'sidebar.menu.unpin': '取消置顶',
  'sidebar.menu.export': '导出',
  'sidebar.menu.delete': '删除',
  'sidebar.search.placeholder': '搜索对话...',
  'sidebar.search.empty': '未找到匹配的对话',
  'sidebar.search.hint': '输入关键词搜索对话',
  'sidebar.search.clear': '清除搜索',
  'sidebar.rename.title': '重命名',
  'sidebar.rename.placeholder': '输入新名称',
  'sidebar.rename.cancel': '取消',
  'sidebar.rename.confirm': '确认',
  'chat.anchorMenu.aria': '对话问题',
  'chat.anchorDot.aria': '问题 {n}',
  'sidebar.time.justNow': '刚刚',
  'sidebar.time.minutesAgo': '{n} 分钟前',
  'sidebar.time.hoursAgo': '{n} 小时前',
  'sidebar.time.daysAgo': '{n} 天前',

  // composer
  'composer.placeholder': '输入消息... (Enter 发送，Shift+Enter 换行)',
  'composer.send': '发送',
  'composer.reflection': '反思模式',
  'composer.reflection.on': '反思模式已开启',
  'composer.reflection.off': '反思模式已关闭',
  'composer.template.default': '默认模版',
  'composer.template.empty': '暂无可用模版',
  'composer.template.aria': '审核模版',
  'composer.executor': '执行',
  'composer.auditor': '审核',
  'composer.executor.aria': '执行模型',
  'composer.auditor.aria': '审核模型',
  'composer.unselected': '未选择',
  'composer.warn.bothMissing': '请先在下方选择「执行模型」和「审核模型」',
  'composer.warn.executorMissing': '请先在下方选择「执行模型」',
  'composer.warn.auditorMissing': '反思模式已开启，请选择「审核模型」（或关闭反思模式）',
  'composer.warn.close': '关闭提示',

  // empty state
  'empty.tagline': '执行 · 审核 · 反思',
  'empty.desc': '让 AI 答案在多轮迭代中持续进化',
  'empty.cta': 'Star on GitHub',
  'empty.cta.aria': '在 GitHub 上为 ThinkLoop 点亮 Star（新窗口打开）',

  // progress
  'progress.eyebrow': '当前流程',
  'progress.round': '第 {n}/{total} 轮',
  'progress.executor.generating': '{m} 正在生成回答',
  'progress.executor.streaming': '{m} 正在输出内容',
  'progress.executor.complete': '{m} 回答完成',
  'progress.audit.sending': '正在发送给{m}审核',
  'progress.audit.auditing': '{m} 正在审核回答',
  'progress.audit.complete': '{m} 审核完成',
  'progress.reflection.generating': '{m} 正在根据审核意见反思',
  'progress.reflection.streaming': '{m} 正在输出改进回答',
  'progress.reflection.complete': '{m} 反思完成',

  // global toast
  'error.toast.close': '关闭错误提示',

  // settings entry
  'settings.title': '设置',
  'settings.hint': 'Cycles · 模型 · 模版',

  // app empty
  'app.export.defaultName': '对话_{date}',
  'app.export.time': '导出时间: {time}',
  'app.empty.create': '创建一个新对话开始聊天',
  'app.empty.select': '选择一个对话',

  // newDialog
  'newDialog.title': '新建对话',
  'newDialog.close': '取消',
  'newDialog.template.title': '选择模版',
  'newDialog.template.hint': '选择对话使用的提示词模版',
  'newDialog.template.builtIn': '内置',
  'newDialog.template.agentLabel': '智能体提示词：',
  'newDialog.template.auditLabel': '审核提示词：',
  'newDialog.template.empty': '（空）',
  'newDialog.model.title': '模型选择',
  'newDialog.model.hint': '默认使用设置中配置的模型，也可为当前对话单独指定',
  'newDialog.model.executor': '执行端',
  'newDialog.model.auditor': '审核端',
  'newDialog.model.useGlobal': '（使用全局设置：{name}）',
  'newDialog.model.unset': '未配置',
  'newDialog.reflection.title': '反思模式',
  'newDialog.reflection.hint': '启用后，系统会对回答进行审核并循环反思改进',
  'newDialog.reflection.on': '已启用',
  'newDialog.reflection.off': '已关闭',
  'newDialog.reflection.cycleHint': '每次回答将经过「执行 → 审核 → 反思」闭环',
  'newDialog.cancel': '取消',
  'newDialog.confirm': '确认创建',

  // settings tabs
  'settings.tab.general': '通用',
  'settings.tab.models': '模型角色',
  'settings.tab.llm': 'LLM 配置',
  'settings.tab.templates': '模版管理',
  'settings.tabs.aria': '设置分类',
  'settings.dirty.aria': '有未保存更改',
  'settings.unsaved.title': '未保存的更改',
  'settings.unsaved.message': 'LLM 模型配置有未保存的更改，确认关闭吗？',
  'settings.unsaved.cancel': '取消',
  'settings.unsaved.confirm': '确认关闭',
  'settings.close.aria': '关闭设置',
  // settings general
  'settings.general.title': '循环配置',
  'settings.general.hint': '每次提问会按设定次数运行「执行 → 审核 → 反思」闭环。',
  'settings.general.cycles': '审核 / 反思循环次数',
  // settings models
  'settings.models.title': '执行端 / 审核端',
  'settings.models.hint': '两个角色相互独立，可指向同一模型。在「LLM 配置」中管理模型列表。',
  'settings.models.executor': '执行端',
  'settings.models.auditor': '审核端',
  'settings.models.placeholder': '-请选择-',
  // settings llm
  'settings.llm.title': 'LLM 模型配置',
  'settings.llm.hint': '添加、编辑或删除 OpenAI-compatible 模型。修改后点击「保存模型配置」写入 models.json。',
  'settings.llm.configured': '已配置的模型',
  'settings.llm.empty': '暂无模型配置',
  'settings.llm.field.name': '名称',
  'settings.llm.field.id': 'ID',
  'settings.llm.field.baseUrl': 'Base URL',
  'settings.llm.field.model': '模型',
  'settings.llm.field.apiKey': 'API Key',
  'settings.llm.apiKey.hint': '点击输入框自动清空，留空则不修改。',
  'settings.llm.delete.aria': '删除模型',
  'settings.llm.add': '+ 添加模型',
  'settings.llm.save': '保存模型配置',
  'settings.llm.saving': '保存中...',
  'settings.llm.savedToast': '模型配置已保存',
  'settings.llm.newModelDefaultName': '新模型',
  // settings templates
  'settings.templates.title': '模版管理',
  'settings.templates.hint': '模版包含智能体提示词和审核提示词，新建对话时可选择。',
  'settings.templates.viewHint': '内置模版为只读查看',
  'settings.templates.field.name': '模版名称',
  'settings.templates.field.namePlaceholder': '例如：代码审查',
  'settings.templates.field.agent': '智能体提示词',
  'settings.templates.field.agentHint': '首次对话时注入到上下文中，后续不再注入。留空则不使用。',
  'settings.templates.field.agentPlaceholder': '你是一个代码审查专家...',
  'settings.templates.field.audit': '审核提示词',
  'settings.templates.field.auditHint': '反思模式中用于审核的提示词，使用 {{TEXT}} 占位待审核内容。',
  'settings.templates.field.auditPlaceholder': '审核以下代码：{{TEXT}}',
  'settings.templates.persist': '持久化保存（重启后保留）',
  'settings.templates.cancel': '取消',
  'settings.templates.back': '返回',
  'settings.templates.update': '更新',
  'settings.templates.save': '保存',
  'settings.templates.create': '新建模版',
  'settings.templates.builtInBadge': '内置',
  'settings.templates.view': '查看',
  'settings.templates.edit': '编辑',
  'settings.templates.delete': '删除',
  'settings.templates.deleteConfirm': '确认删除此模版？',
  'settings.templates.empty': '暂无自定义模版',
  'settings.footer.dirty': 'LLM 配置有未保存的更改',
  'settings.footer.close': '关闭',

  // translate
  'translate.lang.auto': '自动检测',
  'translate.lang.zh': '中文',
  'translate.lang.en': '英文',
  'translate.config.title': 'API 配置',
  'translate.config.baseUrl': 'Base URL',
  'translate.config.apiKey': 'API Key',
  'translate.config.model': 'Model',
  'translate.source.title': '源文本',
  'translate.mode.text': '文本',
  'translate.mode.image': '图片',
  'translate.input.placeholder': '在此粘贴或输入要翻译的文本...',
  'translate.clear.title': '清除',
  'translate.dropzone.text': '拖放、粘贴或点击上传',
  'translate.dropzone.hint': 'PNG / JPG / WebP',
  'translate.image.replace': '替换',
  'translate.image.removeAria': '移除图片',
  'translate.upload': '上传文件',
  'translate.charCount': '{n} 字符',
  'translate.result.title': '翻译结果',
  'translate.result.copyTitle': '复制结果',
  'translate.result.loading': '翻译中...',
  'translate.result.empty': '翻译结果将显示在此处',
  'translate.result.copy': '复制',
  'translate.result.copied': '已复制',
  'translate.go.title': '翻译',

  // prompts
  'prompts.title': '提示词管理',
  'prompts.add.title': '新建提示词',
  'prompts.search.placeholder': '搜索提示词…',
  'prompts.empty': '暂无提示词，点击 + 新建',
  'prompts.copy': '复制',
  'prompts.copied': '已复制',
  'prompts.save': '保存',
  'prompts.menu.copy': '复制',
  'prompts.menu.delete': '删除',
  'prompts.editor.placeholder': '在此编辑提示词内容…',
  'prompts.empty.cta': '选择一个提示词进行编辑',
  'prompts.copyName': '{name} (副本)',
  'prompts.defaultName': '提示词 {n}',

  // locale switcher
  'locale.switcher.aria': '切换语言',
  'locale.zh': '中文',
  'locale.en': 'English',
}

const en: Dict = {
  // tabs / status
  'tab.chat': 'Chat',
  'tab.translate': 'Translate',
  'tab.prompts': 'Prompts',
  'status.connected': 'WebSocket: Connected',
  'status.connecting': 'WebSocket: Connecting…',
  'status.disconnected': 'WebSocket: Disconnected',

  // sidebar
  'sidebar.title': 'Chats',
  'sidebar.search': 'Search chats',
  'sidebar.create': 'New chat',
  'sidebar.collapse': 'Collapse panel',
  'sidebar.expand': 'Expand panel',
  'sidebar.empty': 'No chats yet',
  'sidebar.menu.more': 'More',
  'sidebar.menu.rename': 'Rename',
  'sidebar.menu.pin': 'Pin',
  'sidebar.menu.unpin': 'Unpin',
  'sidebar.menu.export': 'Export',
  'sidebar.menu.delete': 'Delete',
  'sidebar.search.placeholder': 'Search chats...',
  'sidebar.search.empty': 'No matching chats',
  'sidebar.search.hint': 'Type a keyword to search',
  'sidebar.search.clear': 'Clear search',
  'sidebar.rename.title': 'Rename',
  'sidebar.rename.placeholder': 'Enter new name',
  'sidebar.rename.cancel': 'Cancel',
  'sidebar.rename.confirm': 'Confirm',
  'chat.anchorMenu.aria': 'Chat questions',
  'chat.anchorDot.aria': 'Question {n}',
  'sidebar.time.justNow': 'Just now',
  'sidebar.time.minutesAgo': '{n} min ago',
  'sidebar.time.hoursAgo': '{n} h ago',
  'sidebar.time.daysAgo': '{n} d ago',

  // composer
  'composer.placeholder': 'Type a message... (Enter to send, Shift+Enter for newline)',
  'composer.send': 'Send',
  'composer.reflection': 'Reflection',
  'composer.reflection.on': 'Reflection mode on',
  'composer.reflection.off': 'Reflection mode off',
  'composer.template.default': 'Default template',
  'composer.template.empty': 'No templates available',
  'composer.template.aria': 'Audit template',
  'composer.executor': 'Executor',
  'composer.auditor': 'Auditor',
  'composer.executor.aria': 'Executor model',
  'composer.auditor.aria': 'Auditor model',
  'composer.unselected': 'Not set',
  'composer.warn.bothMissing': 'Please select both Executor and Auditor models below',
  'composer.warn.executorMissing': 'Please select the Executor model below',
  'composer.warn.auditorMissing': 'Reflection mode is on — please select an Auditor model (or turn reflection off)',
  'composer.warn.close': 'Dismiss notice',

  // empty state
  'empty.tagline': 'Execute · Audit · Reflect',
  'empty.desc': 'Iterate AI answers across multiple cycles for continuous improvement',
  'empty.cta': 'Star on GitHub',
  'empty.cta.aria': 'Star ThinkLoop on GitHub (opens in new tab)',

  // progress
  'progress.eyebrow': 'Current step',
  'progress.round': 'Round {n}/{total}',
  'progress.executor.generating': '{m} is generating an answer',
  'progress.executor.streaming': '{m} is streaming output',
  'progress.executor.complete': '{m} answer complete',
  'progress.audit.sending': 'Sending to {m} for audit',
  'progress.audit.auditing': '{m} is auditing the answer',
  'progress.audit.complete': '{m} audit complete',
  'progress.reflection.generating': '{m} is reflecting on audit feedback',
  'progress.reflection.streaming': '{m} is streaming improved answer',
  'progress.reflection.complete': '{m} reflection complete',

  // global toast
  'error.toast.close': 'Dismiss error',

  // settings entry
  'settings.title': 'Settings',
  'settings.hint': 'Cycles · Models · Templates',

  // app empty
  'app.export.defaultName': 'Chat_{date}',
  'app.export.time': 'Exported: {time}',
  'app.empty.create': 'Create a new chat to get started',
  'app.empty.select': 'Select a chat',

  // newDialog
  'newDialog.title': 'New chat',
  'newDialog.close': 'Cancel',
  'newDialog.template.title': 'Choose template',
  'newDialog.template.hint': 'Select the prompt template for this chat',
  'newDialog.template.builtIn': 'Built-in',
  'newDialog.template.agentLabel': 'Agent prompt:',
  'newDialog.template.auditLabel': 'Audit prompt:',
  'newDialog.template.empty': '(empty)',
  'newDialog.model.title': 'Model selection',
  'newDialog.model.hint': 'Defaults to the global config; can be overridden per chat',
  'newDialog.model.executor': 'Executor',
  'newDialog.model.auditor': 'Auditor',
  'newDialog.model.useGlobal': '(Use global: {name})',
  'newDialog.model.unset': 'Not set',
  'newDialog.reflection.title': 'Reflection mode',
  'newDialog.reflection.hint': 'When enabled, answers go through audit + reflection cycles',
  'newDialog.reflection.on': 'Enabled',
  'newDialog.reflection.off': 'Disabled',
  'newDialog.reflection.cycleHint': 'Each answer cycles through Execute → Audit → Reflect',
  'newDialog.cancel': 'Cancel',
  'newDialog.confirm': 'Create',

  // settings tabs
  'settings.tab.general': 'General',
  'settings.tab.models': 'Model roles',
  'settings.tab.llm': 'LLM config',
  'settings.tab.templates': 'Templates',
  'settings.tabs.aria': 'Settings categories',
  'settings.dirty.aria': 'Unsaved changes',
  'settings.unsaved.title': 'Unsaved changes',
  'settings.unsaved.message': 'LLM model config has unsaved changes. Close anyway?',
  'settings.unsaved.cancel': 'Cancel',
  'settings.unsaved.confirm': 'Close anyway',
  'settings.close.aria': 'Close settings',
  'settings.general.title': 'Cycle config',
  'settings.general.hint': 'Each question runs Execute → Audit → Reflect for the configured count.',
  'settings.general.cycles': 'Audit / reflection cycles',
  'settings.models.title': 'Executor / Auditor',
  'settings.models.hint': 'The two roles are independent and may point to the same model. Manage models in "LLM Config".',
  'settings.models.executor': 'Executor',
  'settings.models.auditor': 'Auditor',
  'settings.models.placeholder': '- Select -',
  'settings.llm.title': 'LLM model config',
  'settings.llm.hint': 'Add, edit, or delete OpenAI-compatible models. Click "Save model config" to persist to models.json.',
  'settings.llm.configured': 'Configured models',
  'settings.llm.empty': 'No models configured',
  'settings.llm.field.name': 'Name',
  'settings.llm.field.id': 'ID',
  'settings.llm.field.baseUrl': 'Base URL',
  'settings.llm.field.model': 'Model',
  'settings.llm.field.apiKey': 'API Key',
  'settings.llm.apiKey.hint': 'Click the input to clear; leave empty to keep existing.',
  'settings.llm.delete.aria': 'Delete model',
  'settings.llm.add': '+ Add model',
  'settings.llm.save': 'Save model config',
  'settings.llm.saving': 'Saving...',
  'settings.llm.savedToast': 'Model config saved',
  'settings.llm.newModelDefaultName': 'New model',
  'settings.templates.title': 'Templates',
  'settings.templates.hint': 'Templates contain an agent prompt and an audit prompt, selectable when creating a new chat.',
  'settings.templates.viewHint': 'Built-in templates are read-only',
  'settings.templates.field.name': 'Template name',
  'settings.templates.field.namePlaceholder': 'e.g. Code review',
  'settings.templates.field.agent': 'Agent prompt',
  'settings.templates.field.agentHint': 'Injected into context on the first turn only; leave empty to skip.',
  'settings.templates.field.agentPlaceholder': 'You are a code review expert...',
  'settings.templates.field.audit': 'Audit prompt',
  'settings.templates.field.auditHint': 'Used by the audit step in reflection mode. Use {{TEXT}} as the placeholder for the content to audit.',
  'settings.templates.field.auditPlaceholder': 'Audit the following code: {{TEXT}}',
  'settings.templates.persist': 'Persist (keep across restarts)',
  'settings.templates.cancel': 'Cancel',
  'settings.templates.back': 'Back',
  'settings.templates.update': 'Update',
  'settings.templates.save': 'Save',
  'settings.templates.create': 'New template',
  'settings.templates.builtInBadge': 'Built-in',
  'settings.templates.view': 'View',
  'settings.templates.edit': 'Edit',
  'settings.templates.delete': 'Delete',
  'settings.templates.deleteConfirm': 'Delete this template?',
  'settings.templates.empty': 'No custom templates',
  'settings.footer.dirty': 'LLM config has unsaved changes',
  'settings.footer.close': 'Close',

  // translate
  'translate.lang.auto': 'Auto detect',
  'translate.lang.zh': 'Chinese',
  'translate.lang.en': 'English',
  'translate.config.title': 'API config',
  'translate.config.baseUrl': 'Base URL',
  'translate.config.apiKey': 'API Key',
  'translate.config.model': 'Model',
  'translate.source.title': 'Source',
  'translate.mode.text': 'Text',
  'translate.mode.image': 'Image',
  'translate.input.placeholder': 'Paste or type the text to translate...',
  'translate.clear.title': 'Clear',
  'translate.dropzone.text': 'Drag, paste, or click to upload',
  'translate.dropzone.hint': 'PNG / JPG / WebP',
  'translate.image.replace': 'Replace',
  'translate.image.removeAria': 'Remove image',
  'translate.upload': 'Upload file',
  'translate.charCount': '{n} chars',
  'translate.result.title': 'Translation',
  'translate.result.copyTitle': 'Copy result',
  'translate.result.loading': 'Translating...',
  'translate.result.empty': 'Translation will appear here',
  'translate.result.copy': 'Copy',
  'translate.result.copied': 'Copied',
  'translate.go.title': 'Translate',

  // prompts
  'prompts.title': 'Prompts',
  'prompts.add.title': 'New prompt',
  'prompts.search.placeholder': 'Search prompts…',
  'prompts.empty': 'No prompts. Click + to create.',
  'prompts.copy': 'Copy',
  'prompts.copied': 'Copied',
  'prompts.save': 'Save',
  'prompts.menu.copy': 'Duplicate',
  'prompts.menu.delete': 'Delete',
  'prompts.editor.placeholder': 'Edit prompt content…',
  'prompts.empty.cta': 'Select a prompt to edit',
  'prompts.copyName': '{name} (copy)',
  'prompts.defaultName': 'Prompt {n}',

  // locale switcher
  'locale.switcher.aria': 'Switch language',
  'locale.zh': '中文',
  'locale.en': 'English',
}

const dictionaries: Record<Locale, Dict> = { zh, en }

function detectInitialLocale(): Locale {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'zh' || stored === 'en') return stored
  } catch {
    // ignore
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en'
  }
  return 'zh'
}

function format(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match
  )
}

interface I18nContextValue {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (key: string, vars?: Record<string, string | number>) => string
}

const I18nContext = createContext<I18nContextValue | null>(null)

export function I18nProvider({ children, initialLocale }: { children: ReactNode; initialLocale?: Locale }) {
  const [locale, setLocaleState] = useState<Locale>(() => initialLocale ?? detectInitialLocale())

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en'
    }
  }, [locale])

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>): string => {
      const dict = dictionaries[locale]
      const template = dict[key] ?? dictionaries.zh[key] ?? key
      return format(template, vars)
    },
    [locale]
  )

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext)
  if (!ctx) {
    // Fallback: support tests/components rendered without provider — default to zh.
    return {
      locale: 'zh',
      setLocale: () => {},
      t: (key: string, vars?: Record<string, string | number>) =>
        format(dictionaries.zh[key] ?? key, vars),
    }
  }
  return ctx
}
