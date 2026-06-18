import type { AuditReport } from '../../shared/types'

/**
 * 审核流程的协议常量与解析器。
 *
 * 这个模块刻意与具体模型解耦：
 * - 任何 LLM 都可以承担审核角色，只要它的回答里能解析出 ===AUDIT_START===...===AUDIT_END=== 块。
 * - prompt 模板默认值在这里集中维护，前后端共享同一份默认值，避免多处定义漂移。
 * - 输出契约在审核端 prompt 末尾强制追加，让解析逻辑稳定。
 */

/**
 * 用户在设置中清空 prompt 时，自动回退使用此模板。
 * 前端 / server 默认 / orchestrator 兜底都引用这里的常量，保持单一来源。
 *
 * 模板采用「技术文档质量审核专家」的长版本，定义了：评分维度、严重度分级、
 * 工作流和 verdict 划分；与 Output Contract 配合产出可解析的结构化结果。
 */
export const DEFAULT_AUDIT_PROMPT_TEMPLATE = `你是一位专业的内容审核员，擅长跨行业内容审查。请对以下内容进行全面审核。

## 审核维度

### 1. 内容准确性
- 是否存在事实性错误、数据错误或逻辑谬误
- 引用的数据、统计、日期、名称是否准确
- 专业术语使用是否规范正确

### 2. 内容完整性
- 是否涵盖了该主题必要的核心信息
- 论述是否充分，是否存在关键信息遗漏
- 结论是否有充分的前提支撑

### 3. 信息来源可靠性
- 引用的信息来源是否权威、可靠（官方文档、学术论文、权威媒体报道等）
- 是否存在未经核实的传闻、推测或过时信息
- 是否错误地引用或曲解了原始来源

### 4. 示例与论据质量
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

## Task

{{TEXT}}

请审核`

/**
 * 固定输出契约：所有审核 prompt 末尾必须强制要求这段，确保解析逻辑稳定。
 * 用户自定义 prompt 时不要在自定义文本中重复指定输出格式 —— orchestrator 会自动追加。
 */
export const AUDIT_OUTPUT_CONTRACT = `

## Output Contract（必须严格遵守，禁止添加任何其他内容）

必须严格按照以下格式返回：

===AUDIT_START===
score:7
verdict:needs_improvement

[high] 准确性: 问题描述
suggestion: 改进建议
===AUDIT_END===

如果文本完全符合要求：

===AUDIT_START===
score:10
verdict:pass
===AUDIT_END===
`

/**
 * 渲染审核 prompt：把 {{TEXT}} 占位换成待审核文本，并追加输出契约。
 * @param template 用户自定义模板；为空或不含 {{TEXT}} 时回退到默认模板。
 * @param text 待审核内容。
 */
export function renderAuditPrompt(template: string | undefined, text: string): string {
  const base = (template && template.includes('{{TEXT}}')) ? template : DEFAULT_AUDIT_PROMPT_TEMPLATE
  return base.replace('{{TEXT}}', text) + AUDIT_OUTPUT_CONTRACT
}

/**
 * 把不同的严重度标签统一映射为内部的 high/medium/low。
 * 支持：
 *  - 英文：high / medium / low（大小写不敏感）
 *  - 中文：P0-严重 / P1-中等 / P2-轻微 / P3-提示（以及 P0/P1/P2 不带后缀）
 */
function normalizeSeverity(raw: string): 'high' | 'medium' | 'low' {
  const s = raw.trim().toLowerCase()
  if (s === 'high' || s.startsWith('p0')) return 'high'
  if (s === 'medium' || s.startsWith('p1')) return 'medium'
  if (s === 'low' || s.startsWith('p2') || s.startsWith('p3')) return 'low'
  return 'medium'
}

/**
 * 从审核端的原始文本中解析出 AuditReport。
 * 兼容三种输入：
 * 1. 标准的 ===AUDIT_START===...===AUDIT_END=== 包围块
 * 2. 缺标记但仍能找到 score/verdict/[severity] 行的退化输出
 * 3. 完全无法解析时返回默认 needs_improvement 报告
 */
export function parseAuditReport(text: string): AuditReport {
  try {
    console.log(`[AuditProtocol] Parsing audit report...`)
    const startMarker = '===AUDIT_START==='
    const endMarker = '===AUDIT_END==='

    const startIndex = text.indexOf(startMarker)
    const endIndex = text.indexOf(endMarker)

    if (startIndex === -1 || endIndex === -1) {
      console.error(`[AuditProtocol] Missing markers; attempting loose extraction`)

      const scoreMatch = text.match(/score\s*[:：]\s*(\d+)/i)
      const verdictMatch = text.match(/verdict\s*[:：]\s*(pass|needs_improvement)/i)

      if (scoreMatch || verdictMatch) {
        const score = scoreMatch ? parseInt(scoreMatch[1], 10) : 7
        const verdict = verdictMatch?.[1] === 'pass' ? 'pass' : 'needs_improvement'
        console.log(`[AuditProtocol] Loose: score=${score}, verdict=${verdict}`)

        const issues: any[] = []
        const issueMatches = text.matchAll(/^\[(high|medium|low|P0[^\]]*|P1[^\]]*|P2[^\]]*|P3[^\]]*)\]\s*([^:：\n]+)[：:]\s*([^\n]*)$/gim)

        for (const match of issueMatches) {
          issues.push({
            severity: normalizeSeverity(match[1]),
            description: match[2] ? `${match[2]}: ${match[3]}` : match[3],
            suggestion: ''
          })
        }

        const suggestionMatches = text.matchAll(/^suggestion[：:]\s*([^\n]*)$/gim)
        let suggestionIndex = 0
        for (const match of suggestionMatches) {
          if (suggestionIndex < issues.length) {
            issues[suggestionIndex].suggestion = match[1]
          }
          suggestionIndex++
        }

        return { overall_score: score, verdict, issues }
      }

      return { overall_score: 7, verdict: 'needs_improvement', issues: [] }
    }

    const content = text.substring(startIndex + startMarker.length, endIndex).trim()
    console.log(`[AuditProtocol] Extracted content, length: ${content.length}`)

    let overall_score = 5
    let verdict: 'pass' | 'needs_improvement' = 'needs_improvement'
    const issues: any[] = []

    for (const line of content.split('\n')) {
      const trimmed = line.trim()

      const scoreMatch = trimmed.match(/^score\s*[:：]\s*(\d+)$/i)
      if (scoreMatch) {
        overall_score = parseInt(scoreMatch[1], 10)
        if (overall_score < 1) overall_score = 1
        if (overall_score > 10) overall_score = 10
        continue
      }

      const verdictMatch = trimmed.match(/^verdict\s*[:：]\s*(pass|needs_improvement)$/i)
      if (verdictMatch) {
        verdict = verdictMatch[1].toLowerCase() as 'pass' | 'needs_improvement'
        continue
      }

      const issueMatch = trimmed.match(/^\[(high|medium|low|P0[^\]]*|P1[^\]]*|P2[^\]]*|P3[^\]]*)\]\s*(.+)$/i)
      if (issueMatch) {
        const severity = normalizeSeverity(issueMatch[1])
        const rest = issueMatch[2]
        const colonIndex = rest.search(/[:：]/)
        if (colonIndex !== -1) {
          issues.push({
            severity,
            dimension: rest.substring(0, colonIndex).trim(),
            description: rest.substring(colonIndex + 1).trim(),
            suggestion: ''
          })
        } else {
          issues.push({
            severity,
            dimension: '',
            description: rest,
            suggestion: ''
          })
        }
        continue
      }

      const suggestionMatch = trimmed.match(/^suggestion\s*[:：]\s*(.+)$/i)
      if (suggestionMatch && issues.length > 0) {
        issues[issues.length - 1].suggestion = suggestionMatch[1].trim()
      }
    }

    console.log(`[AuditProtocol] Parsed: score=${overall_score}, verdict=${verdict}, issues=${issues.length}`)

    return {
      overall_score,
      verdict,
      issues: issues.map(i => ({
        severity: i.severity,
        description: i.dimension ? `${i.dimension}: ${i.description}` : i.description,
        suggestion: i.suggestion
      }))
    }
  } catch (err) {
    console.error(`[AuditProtocol] Parse error: ${err}`)
    return { overall_score: 7, verdict: 'needs_improvement', issues: [] }
  }
}
