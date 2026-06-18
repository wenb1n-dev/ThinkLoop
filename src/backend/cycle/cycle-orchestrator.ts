import type { ExecutorProvider, AuditorProvider } from '../api-provider'
import { renderAuditPrompt } from '../audit/audit-protocol'
import { withRetry } from './retry'
import type { AuditReport } from '../../shared/types'

export type CycleEvent =
  | { type: 'cycle:start'; totalCycles: number }
  | { type: 'executor:generating'; round: number; step: 'initial' | 'reflection' }
  | { type: 'executor:streaming'; round: number; step: 'initial' | 'reflection' }
  | { type: 'executor:response'; round: number; step: 'initial' | 'reflection'; content: string }
  | { type: 'executor:complete'; round: number; step: 'initial' | 'reflection'; content: string }
  | { type: 'audit:sending'; round: number }
  | { type: 'audit:auditing'; round: number }
  | { type: 'audit:report'; round: number; report: AuditReport }
  | { type: 'reflection:generating'; round: number }
  | { type: 'reflection:streaming'; round: number }
  | { type: 'reflection:complete'; round: number; content: string }
  | { type: 'cycle:complete'; finalAnswer: string; rounds: CycleRound[] }
  | { type: 'cycle:error'; message: string }

export interface CycleRound {
  auditReport: AuditReport
  preAuditContent: string
  reflectionContent: string
}

export interface CycleConfig {
  question: string
  executor: ExecutorProvider
  auditor: AuditorProvider | null
  auditPromptTemplate?: string
  auditPrompt?: string
  reflectionEnabled?: boolean
  maxCycles: number
  conversationHistory?: Array<{ role: string; content: string }>
}

export async function* runCycle(config: CycleConfig): AsyncGenerator<CycleEvent> {
  const {
    question, executor, auditor, auditPromptTemplate, auditPrompt, maxCycles, conversationHistory,
  } = config
  const reflectionEnabled = config.reflectionEnabled ?? true
  const rounds: CycleRound[] = []

  const effectiveAuditTemplate = auditPrompt ?? auditPromptTemplate

  console.log(`[Cycle] Starting cycle with ${maxCycles} max cycles, question: ${question.substring(0, 50)}..., executor=${executor.id}, auditor=${auditor?.id ?? 'none'}, reflectionEnabled=${reflectionEnabled}`)

  yield { type: 'cycle:start', totalCycles: maxCycles }

  yield { type: 'executor:generating', round: 1, step: 'initial' }
  yield { type: 'executor:streaming', round: 1, step: 'initial' }
  let currentAnswer: string
  try {
    console.log(`[Cycle] Calling executor(${executor.id}) for initial response...`)
    const result = await withRetry(() => executor.ask(question, conversationHistory))
    currentAnswer = result.content
    console.log(`[Cycle] Executor initial response received, length: ${currentAnswer?.length || 0}`)
    yield { type: 'executor:response', round: 1, step: 'initial', content: currentAnswer }
    yield { type: 'executor:complete', round: 1, step: 'initial', content: currentAnswer }
  } catch (err) {
    console.error(`[Cycle] Executor initial error:`, err)
    yield { type: 'cycle:error', message: err instanceof Error ? err.message : 'Executor generation failed' }
    return
  }

  if (!reflectionEnabled) {
    console.log(`[Cycle] reflectionEnabled=false, skipping audit/reflect loop.`)
    yield { type: 'cycle:complete', finalAnswer: currentAnswer, rounds: [] }
    return
  }

  if (!auditor) {
    console.error(`[Cycle] reflectionEnabled=true but auditor is null`)
    yield { type: 'cycle:error', message: 'Auditor model is required when reflection mode is enabled' }
    return
  }

  for (let round = 1; round <= maxCycles; round++) {
    console.log(`[Cycle] ===== Round ${round} of ${maxCycles} =====`)

    yield { type: 'audit:sending', round }
    console.log(`[Cycle] Round ${round}: Sending to auditor(${auditor.id}) for audit...`)
    yield { type: 'audit:auditing', round }

    let report: AuditReport
    try {
      const auditPromptRendered = renderAuditPrompt(effectiveAuditTemplate, currentAnswer)
      report = await withRetry(() => auditor.audit(auditPromptRendered))
      console.log(`[Cycle] Round ${round}: Audit report received:`)
      console.log(`[Cycle]   score: ${report.overall_score}`)
      console.log(`[Cycle]   verdict: ${report.verdict}`)
      yield { type: 'audit:report', round, report }
    } catch (err) {
      console.error(`[Cycle] Round ${round}: Audit error:`, err)
      yield { type: 'cycle:error', message: err instanceof Error ? err.message : 'Audit failed' }
      return
    }

    if (report.verdict === 'pass') {
      console.log(`[Cycle] Round ${round}: verdict=pass, short-circuiting.`)
      rounds.push({ auditReport: report, preAuditContent: currentAnswer, reflectionContent: currentAnswer })
      break
    }

    yield { type: 'reflection:generating', round }
    yield { type: 'reflection:streaming', round }
    console.log(`[Cycle] Round ${round}: Calling executor(${executor.id}) for reflection...`)
    const preAuditContent = currentAnswer

    try {
      const reflectionPrompt = buildReflectionPrompt(question, currentAnswer, report)
      console.log(`[Cycle] Round ${round}: Reflection prompt length: ${reflectionPrompt.length}`)
      const reflectHistory = [
        ...(conversationHistory || []),
        { role: 'assistant', content: currentAnswer },
      ]
      const reflectionResult = await withRetry(() => executor.ask(reflectionPrompt, reflectHistory))
      const reflection = reflectionResult.content
      console.log(`[Cycle] Round ${round}: Executor reflection received, length: ${reflection?.length || 0}`)
      currentAnswer = reflection
      yield { type: 'reflection:complete', round, content: reflection }
      rounds.push({ auditReport: report, preAuditContent, reflectionContent: reflection })
    } catch (err) {
      console.error(`[Cycle] Round ${round}: Executor reflection error:`, err)
      yield { type: 'cycle:error', message: err instanceof Error ? err.message : 'Reflection failed' }
      return
    }
  }

  if (rounds.length > 0) {
    console.log(`[Cycle] All rounds complete, final answer length: ${currentAnswer.length}`)
    yield { type: 'cycle:complete', finalAnswer: currentAnswer, rounds }
  }
}

function buildReflectionPrompt(question: string, answer: string, report: AuditReport): string {
  const issuesText = report.issues.length > 0
    ? report.issues.map(i => `[${i.severity}] ${i.description}\n建议: ${i.suggestion}`).join('\n')
    : '暂无明显问题'

  return `
# Role: 技术文档精准修复专家

## Input Context
- 审核报告得分：${report.overall_score}/10
- 审核结论：${report.verdict === 'pass' ? '通过' : '需要改进'}
- 审核发现的问题列表：
${issuesText}

## Task
根据审核报告对前面的输出内容进行精准修复。若审核结论为"通过"，则直接输出原文并说明无需修改；若为"需要改进"，请严格执行以下修复协议。

## Repair Protocol (修复协议)

### 1. 问题分类与响应策略
对每个审核问题进行预处理：
- ✅ **有效问题**：审核意见准确且有官方依据 → 执行修复
- ⚠️ **存疑问题**：审核意见模糊或缺乏依据 → 标记为[待确认]，保留原文并在注释中说明理由
- ❌ **无效/错误问题**：审核意见与最新官方文档冲突 → 拒绝修改，在输出中明确反驳并附官方链接

### 2. 最小修改原则
- 仅修改与问题直接相关的段落/代码块
- 严禁重写未提及问题的正确内容
- 保持原文的术语体系、格式规范和语气风格一致

### 3. 修复执行标准
| 问题类型 | 修复动作 | 验证标准 |
|---------|---------|---------|
| 时效性过时 | 替换为最新官方写法，注明适用版本 | 代码/配置可在最新版环境运行 |
| 内容遗漏 | 补充缺失步骤/参数/前置条件 | 操作链路完整闭环 |
| 事实性错误 | 纠正为官方标准表述 | 与官方文档逐字对齐 |
| 表述不清 | 重构句式，增加示例或图解说明 | 无歧义，新手可理解 |

### 4. 输出格式要求
请按以下结构输出修复后的文档：

#### 📝 修复变更日志
| # | 审核问题摘要 | 响应策略 | 修改位置 | 变更说明 |
|---|------------|---------|---------|---------|
| 1 | ... | ✅修复 / ⚠️待确认 / ❌拒绝 | §2.3 | ... |

#### 📄 修复后完整文档
[输出完整的、可直接使用的文档内容，不要省略任何未修改的部分]

#### ✅ 自我验证清单
- [ ] 所有✅类问题均已修复且附带版本标注
- [ ] 未引入新的技术错误或过时信息
- [ ] 代码示例语法正确，参数名与最新版API一致
- [ ] 文档结构完整，无断裂或占位符
- [ ] ⚠️和❌类问题已在变更日志中充分说明理由

## Constraints
- 修复内容必须基于最新官方文档，不得凭记忆编造
- 若某个问题无法独立修复（需依赖外部资源/环境），明确标注[需人工介入]
- 输出语言与原文保持一致
  `
}
