import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import ProgressIndicator from '../ProgressIndicator'

const MODELS = [
  { id: 'kimi', name: 'Kimi', baseURL: '', apiKey: '', model: '' },
  { id: 'qianwen', name: '千问', baseURL: '', apiKey: '', model: '' },
  { id: 'deepseek', name: 'DeepSeek', baseURL: '', apiKey: '', model: '' },
]

describe('ProgressIndicator', () => {
  it('renders nothing when idle', () => {
    const { container } = render(
      <ProgressIndicator phase="idle" currentRound={0} totalCycles={2} executorModel="kimi" auditorModel="qianwen" models={MODELS} />
    )
    expect(container.innerHTML).toBe('')
  })

  it('shows current executor generation step', () => {
    render(
      <ProgressIndicator phase="executor:generating" currentRound={1} totalCycles={2} executorModel="kimi" auditorModel="qianwen" models={MODELS} />
    )
    expect(screen.getByText('Kimi 正在生成回答')).toBeInTheDocument()
    expect(screen.getByText('第 1/2 轮')).toBeInTheDocument()
  })

  it('shows audit node description', () => {
    render(
      <ProgressIndicator phase="audit:auditing" currentRound={1} totalCycles={3} executorModel="kimi" auditorModel="qianwen" models={MODELS} />
    )
    expect(screen.getByText('千问正在审核回答')).toBeInTheDocument()
  })
})
