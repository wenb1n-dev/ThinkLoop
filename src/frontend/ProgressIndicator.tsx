import type { ModelConfig } from '../shared/types'

interface ProgressIndicatorProps {
  phase: 'idle' | 'executor:generating' | 'executor:streaming' | 'executor:complete' | 'audit:sending' | 'audit:auditing' | 'audit:complete' | 'reflection:generating' | 'reflection:streaming' | 'reflection:complete'
  currentRound: number
  totalCycles: number
  executorModel: string
  auditorModel: string
  models: ModelConfig[]
  showNodes?: boolean
}

type StepStatus = 'done' | 'active' | 'pending'

type FlowNode = {
  key: 'executor' | 'audit' | 'reflection'
  title: string
  description: string
  badge: string
}

function getModelLabel(models: ModelConfig[], id: string): string {
  return models.find(m => m.id === id)?.name || id
}

function getModelBadge(models: ModelConfig[], id: string): string {
  const m = models.find(m => m.id === id)
  return m ? m.name.charAt(0) : id.charAt(0).toUpperCase()
}

function buildPhaseText(models: ModelConfig[], executor: string, auditor: string): Record<ProgressIndicatorProps['phase'], string> {
  const exec = getModelLabel(models, executor)
  const aud = getModelLabel(models, auditor)
  return {
    idle: '',
    'executor:generating': `${exec} 正在生成回答`,
    'executor:streaming': `${exec} 正在输出内容`,
    'executor:complete': `${exec} 回答完成`,
    'audit:sending': `正在发送给${aud}审核`,
    'audit:auditing': `${aud} 正在审核回答`,
    'audit:complete': `${aud} 审核完成`,
    'reflection:generating': `${exec} 正在根据审核意见反思`,
    'reflection:streaming': `${exec} 正在输出改进回答`,
    'reflection:complete': `${exec} 反思完成`,
  }
}

function getRoundNodes(round: number, totalCycles: number, executor: string, auditor: string, models: ModelConfig[]): FlowNode[] {
  const isFirstRound = round === 1
  const exec = getModelLabel(models, executor)
  const aud = getModelLabel(models, auditor)
  const execBadge = getModelBadge(models, executor)
  const audBadge = getModelBadge(models, auditor)

  return [
    {
      key: 'executor',
      title: isFirstRound ? `${exec} 生成` : `${exec} 改进`,
      description: isFirstRound ? '生成初始回答' : '承接上一轮反思结果',
      badge: execBadge,
    },
    {
      key: 'audit',
      title: `${aud} 审核`,
      description: '检查事实、完整性与可改进点',
      badge: audBadge,
    },
    {
      key: 'reflection',
      title: `${exec} 反思`,
      description: round === totalCycles ? '输出最终改进回答' : '按审核意见优化回答',
      badge: execBadge,
    },
  ]
}

function getNodeStatus(round: number, node: FlowNode, phase: ProgressIndicatorProps['phase'], currentRound: number): StepStatus {
  if (round < currentRound) return 'done'
  if (round > currentRound) return 'pending'

  if (node.key === 'executor') {
    if (phase.startsWith('executor:')) return phase === 'executor:complete' ? 'done' : 'active'
    return phase === 'idle' ? 'pending' : 'done'
  }

  if (node.key === 'audit') {
    if (phase.startsWith('audit:')) return phase === 'audit:complete' ? 'done' : 'active'
    if (phase.startsWith('reflection:')) return 'done'
    return 'pending'
  }

  if (phase.startsWith('reflection:')) return phase === 'reflection:complete' ? 'done' : 'active'
  return 'pending'
}

export default function ProgressIndicator({ phase, currentRound, totalCycles, executorModel, auditorModel, models, showNodes = true }: ProgressIndicatorProps) {
  if (phase === 'idle') return null

  const safeRound = Math.max(currentRound, 1)
  const phaseWeight = phase.startsWith('executor:') ? 0 : phase.startsWith('audit:') ? 1 : 2
  const progress = Math.min((((safeRound - 1) * 3 + phaseWeight + 1) / (totalCycles * 3)) * 100, 100)
  const phaseText = buildPhaseText(models, executorModel, auditorModel)

  return (
    <section className="progress-indicator" aria-label="审核反思进度">
      <div className="progress-summary">
        <div>
          <p className="progress-eyebrow">当前流程</p>
          <p className="progress-title">{phaseText[phase]}</p>
        </div>
        {showNodes && <span className="progress-round">第 {safeRound}/{totalCycles} 轮</span>}
      </div>

      <div className="progress-bar" aria-hidden="true">
        <div className="progress-fill" style={{ width: `${progress}%` }} />
      </div>

      {showNodes && (
        <div className="flow-rounds">
          {Array.from({ length: totalCycles }, (_, index) => {
            const round = index + 1
            const nodes = getRoundNodes(round, totalCycles, executorModel, auditorModel, models)

            return (
              <div className="flow-round" key={round}>
                <div className="flow-round-label">第 {round} 轮</div>
                <div className="flow-nodes">
                  {nodes.map((node, nodeIndex) => {
                    const status = getNodeStatus(round, node, phase, safeRound)

                    return (
                      <div className="flow-node-group" key={node.key}>
                        <div className={`flow-node ${status}`}>
                          <span className="flow-node-badge">{node.badge}</span>
                          <span className="flow-node-copy">
                            <span className="flow-node-title">{node.title}</span>
                            <span className="flow-node-description">{node.description}</span>
                          </span>
                        </div>
                        {nodeIndex < nodes.length - 1 && <span className={`flow-arrow ${status}`}>→</span>}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
