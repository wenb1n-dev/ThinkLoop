import type { ChatTemplate } from '../../shared/types'
import fs from 'fs'
import path from 'path'

let idCounter = 0
function generateId(): string {
  return `tpl_${Date.now()}_${++idCounter}`
}

export const DEFAULT_TEMPLATE_ID = 'default'

export const DEFAULT_AGENT_PROMPT = `你是一位专业、严谨的智能助手。在回答问题时，请遵循以下原则：

1. 回答应准确、完整、有条理，优先使用官方和权威信息源
2. 涉及数据、统计、日期等信息时确保准确，不确定时请明确说明
3. 如果提供代码或技术示例，确保示例完整、可运行、无遗漏关键步骤
4. 结构化输出更易于理解，适当使用标题、列表、表格等格式
5. 知之为知之，不知为不知——对不确定的内容坦诚说明，不要编造答案`

export const DEFAULT_AUDIT_PROMPT = `你是一位专业的内容审核员，擅长跨行业内容审查。请对以下内容进行全面审核，重点关注以下几个方面：

## 审核维度

### 1. 内容准确性 (Accuracy)
- 是否存在事实性错误、数据错误或逻辑谬误
- 引用的数据、统计、日期、名称是否准确
- 专业术语使用是否规范正确

### 2. 内容完整性 (Completeness)  
- 是否涵盖了该主题必要的核心信息
- 论述是否充分，是否存在关键信息遗漏
- 结论是否有充分的前提支撑

### 3. 信息来源可靠性 (Source Reliability)
- 引用的信息来源是否权威、可靠（官方文档、学术论文、权威媒体报道等）
- 是否存在未经核实的传闻、推测或过时信息
- 是否错误地引用/曲解了原始来源

### 4. 示例与论据质量 (Example Quality)
- 示例（代码、数据案例、场景说明等）是否正确无误
- 示例是否完整、可理解、可复现
- 示例是否与所述内容一致，是否存在误导性

## 评分规则（10 分制）

- **9-10 分**：内容准确完整，来源可靠，示例正确，可直接使用
- **7-8 分**：存在少量非关键性问题，稍作修正即可
- **5-6 分**：存在明显问题或遗漏，需要中等程度的修改
- **3-4 分**：存在严重问题或多处错误，需要大幅修改
- **1-2 分**：内容基本不可用，存在根本性错误

问题严重程度标记：
- **[high]**：事实错误、数据错误、严重误导性表述
- **[medium]**：关键信息遗漏、来源不可靠、示例不完整
- **[low]**：轻微笔误、格式问题、非核心细节缺失

待审核内容：
{{TEXT}}`

function createBuiltInTemplates(): ChatTemplate[] {
  return [
    {
      id: DEFAULT_TEMPLATE_ID,
      name: '默认模版',
      agentPrompt: DEFAULT_AGENT_PROMPT,
      auditPrompt: DEFAULT_AUDIT_PROMPT,
      builtIn: true,
    },
  ]
}

export interface TemplateManagerOptions {
  persist?: boolean
  storagePath?: string
}

export interface TemplateManager {
  list(): ChatTemplate[]
  get(id: string): ChatTemplate | undefined
  create(data: { name: string; agentPrompt: string; auditPrompt: string; persist?: boolean }): ChatTemplate
  update(id: string, data: { name?: string; agentPrompt?: string; auditPrompt?: string }): ChatTemplate | undefined
  delete(id: string): boolean
}

export function createTemplateManager(options: TemplateManagerOptions = {}): TemplateManager {
  const builtIn = createBuiltInTemplates()
  const customTemplates = new Map<string, ChatTemplate>()
  let storagePath = options.storagePath ?? ''

  if (options.persist !== false && storagePath) {
    loadFromDisk()
  }

  function loadFromDisk() {
    try {
      if (fs.existsSync(storagePath)) {
        const raw = fs.readFileSync(storagePath, 'utf-8')
        const parsed: ChatTemplate[] = JSON.parse(raw)
        for (const tpl of parsed) {
          customTemplates.set(tpl.id, tpl)
        }
      }
    } catch (err) {
      console.error('[TemplateManager] Failed to load templates:', err)
    }
  }

  function saveToDisk() {
    if (!storagePath) return
    try {
      const dir = path.dirname(storagePath)
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true })
      }
      const data = Array.from(customTemplates.values()).filter(t => !t.builtIn)
      fs.writeFileSync(storagePath, JSON.stringify(data, null, 2), 'utf-8')
    } catch (err) {
      console.error('[TemplateManager] Failed to save templates:', err)
    }
  }

  return {
    list(): ChatTemplate[] {
      return [...builtIn, ...Array.from(customTemplates.values())]
    },

    get(id: string): ChatTemplate | undefined {
      const built = builtIn.find(t => t.id === id)
      if (built) return built
      return customTemplates.get(id)
    },

    create(data): ChatTemplate {
      const tpl: ChatTemplate = {
        id: generateId(),
        name: data.name,
        agentPrompt: data.agentPrompt,
        auditPrompt: data.auditPrompt,
        builtIn: false,
      }
      customTemplates.set(tpl.id, tpl)
      if (data.persist !== false) {
        saveToDisk()
      }
      return tpl
    },

    update(id, data): ChatTemplate | undefined {
      const tpl = customTemplates.get(id)
      if (!tpl) return undefined
      if (data.name !== undefined) tpl.name = data.name
      if (data.agentPrompt !== undefined) tpl.agentPrompt = data.agentPrompt
      if (data.auditPrompt !== undefined) tpl.auditPrompt = data.auditPrompt
      saveToDisk()
      return tpl
    },

    delete(id): boolean {
      const built = builtIn.find(t => t.id === id)
      if (built) return false
      const existed = customTemplates.has(id)
      if (!existed) return false
      customTemplates.delete(id)
      saveToDisk()
      return true
    },
  }
}
