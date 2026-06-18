import { describe, it, expect } from 'vitest'
import { runCycle, CycleEvent } from '../cycle/cycle-orchestrator'
import type { ExecutorProvider, AuditorProvider } from '../api-provider'
import type { AuditReport } from '../../shared/types'

function createMockExecutor(prefix: string): ExecutorProvider {
  return {
    id: 'mock-exec',
    async ask(question: string) {
      return { content: `${prefix}: ${question}` }
    },
  }
}

function createMockAuditor(score: number, verdict: 'pass' | 'needs_improvement'): AuditorProvider {
  let callCount = 0
  return {
    id: 'mock-audit',
    async audit(): Promise<AuditReport> {
      callCount++
      return {
        issues: [{
          severity: 'low' as const,
          description: `Issue from round ${callCount}`,
          suggestion: `Improve round ${callCount}`,
        }],
        overall_score: score,
        verdict,
      }
    },
  }
}

async function collectEvents(overrides: Partial<Parameters<typeof runCycle>[0]> = {}): Promise<CycleEvent[]> {
  const events: CycleEvent[] = []
  for await (const event of runCycle({
    question: 'test',
    executor: createMockExecutor('Exec'),
    auditor: createMockAuditor(8, 'needs_improvement'),
    maxCycles: 1,
    ...overrides,
  })) {
    events.push(event)
  }
  return events
}

describe('CycleOrchestrator', () => {
  it('completes one full audit-reflection cycle', async () => {
    const events = await collectEvents({
      question: 'What is GIL?',
      executor: createMockExecutor('Exec'),
      auditor: createMockAuditor(8, 'needs_improvement'),
      maxCycles: 1,
    })

    expect(events[0].type).toBe('cycle:start')
    expect(events.some(e => e.type === 'executor:response')).toBe(true)
    expect(events.filter(e => e.type === 'audit:report')).toHaveLength(1)
    expect(events.filter(e => e.type === 'reflection:complete')).toHaveLength(1)
    expect(events[events.length - 1].type).toBe('cycle:complete')
  })

  it('runs reflection after every audit round', async () => {
    const events = await collectEvents({ maxCycles: 3 })

    expect(events.filter(e => e.type === 'audit:report')).toHaveLength(3)
    expect(events.filter(e => e.type === 'reflection:complete')).toHaveLength(3)

    const completeEvent = events.find(e => e.type === 'cycle:complete')
    expect(completeEvent).toBeDefined()
    expect(completeEvent!.type === 'cycle:complete' && completeEvent!.rounds).toHaveLength(3)
  })

  it('short-circuits remaining rounds and skips reflection when audit verdict is pass', async () => {
    const events = await collectEvents({
      auditor: createMockAuditor(9, 'pass'),
      maxCycles: 3,
    })

    expect(events.filter(e => e.type === 'audit:report')).toHaveLength(1)
    expect(events.filter(e => e.type === 'reflection:complete')).toHaveLength(0)
    expect(events.filter(e => e.type === 'reflection:generating')).toHaveLength(0)

    const completeEvent = events.find(e => e.type === 'cycle:complete')
    expect(completeEvent).toBeDefined()
    if (completeEvent?.type === 'cycle:complete') {
      expect(completeEvent.finalAnswer).toBe('Exec: test')
    }
  })

  it('passes audit report context into reflection prompt', async () => {
    const prompts: string[] = []
    const executor: ExecutorProvider = {
      id: 'mock-exec',
      async ask(question: string) {
        prompts.push(question)
        return { content: `Response to: ${question}` }
      },
    }

    await collectEvents({
      question: 'Original question',
      executor,
      auditor: createMockAuditor(5, 'needs_improvement'),
      maxCycles: 1,
    })

    const reflectionPrompt = prompts[1]
    expect(reflectionPrompt).toContain('Issue from round 1')
    expect(reflectionPrompt).toContain('Improve round 1')
  })

  it('renders user-provided audit prompt template with {{TEXT}} substitution', async () => {
    const auditPrompts: string[] = []
    const auditor: AuditorProvider = {
      id: 'mock-audit',
      async audit(prompt) {
        auditPrompts.push(prompt)
        return { issues: [], overall_score: 9, verdict: 'pass' }
      },
    }

    await collectEvents({
      executor: createMockExecutor('Exec'),
      auditor,
      maxCycles: 1,
      auditPromptTemplate: '请检查代码风格：\n{{TEXT}}\n仅检查格式问题。',
    })

    expect(auditPrompts).toHaveLength(1)
    expect(auditPrompts[0]).toContain('请检查代码风格')
    expect(auditPrompts[0]).toContain('Exec: test')
    expect(auditPrompts[0]).toContain('仅检查格式问题')
    expect(auditPrompts[0]).toContain('===AUDIT_START===')
  })

  it('does not duplicate the current question into history', async () => {
    const receivedHistories: Array<Array<{ role: string; content: string }> | undefined> = []
    const receivedQuestions: string[] = []
    const executor: ExecutorProvider = {
      id: 'mock-exec',
      async ask(question, history) {
        receivedQuestions.push(question)
        receivedHistories.push(history)
        return { content: 'mock-answer' }
      },
    }

    const priorHistory = [
      { role: 'user', content: '上一轮提问' },
      { role: 'assistant', content: '上一轮回答' },
    ]

    await collectEvents({
      question: '当前问题',
      executor,
      auditor: {
        id: 'mock-audit',
        async audit() { return { issues: [], overall_score: 9, verdict: 'pass' } },
      },
      maxCycles: 1,
      conversationHistory: priorHistory,
    })

    expect(receivedQuestions[0]).toBe('当前问题')
    expect(receivedHistories[0]).toEqual(priorHistory)
    expect(receivedHistories[0]?.some(m => m.content === '当前问题')).toBe(false)
  })

  it('skips all audit and reflection when reflectionEnabled is false', async () => {
    const events = await collectEvents({
      maxCycles: 3,
      reflectionEnabled: false,
    })

    expect(events.filter(e => e.type === 'audit:report')).toHaveLength(0)
    expect(events.filter(e => e.type === 'reflection:complete')).toHaveLength(0)
    expect(events.filter(e => e.type === 'reflection:generating')).toHaveLength(0)
    const completeEvent = events.find(e => e.type === 'cycle:complete')
    expect(completeEvent).toBeDefined()
    if (completeEvent?.type === 'cycle:complete') {
      expect(completeEvent.finalAnswer).toBe('Exec: test')
      expect(completeEvent.rounds).toHaveLength(0)
    }
  })

  it('uses session-bound auditPrompt when provided', async () => {
    const auditPrompts: string[] = []
    const auditor: AuditorProvider = {
      id: 'mock-audit',
      async audit(prompt) {
        auditPrompts.push(prompt)
        return { issues: [], overall_score: 9, verdict: 'pass' }
      },
    }

    await collectEvents({
      executor: createMockExecutor('Exec'),
      auditor,
      maxCycles: 1,
      auditPrompt: '自定义审核：{{TEXT}}',
    })

    expect(auditPrompts).toHaveLength(1)
    expect(auditPrompts[0]).toContain('自定义审核')
    expect(auditPrompts[0]).toContain('Exec: test')
  })
})
