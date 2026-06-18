import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import AuditReportPanel from '../AuditReportPanel'
import type { AuditReport } from '../../shared/types'

const sampleReport: AuditReport = {
  issues: [
    { severity: 'high', description: 'Factual error', suggestion: 'Correct the date' },
    { severity: 'low', description: 'Missing example', suggestion: 'Add a code sample' },
  ],
  overall_score: 6,
  verdict: 'needs_improvement',
}

describe('AuditReportPanel', () => {
  it('renders inline summary bar with round count and verdicts', () => {
    render(
      <AuditReportPanel reports={[{ round: 1, report: sampleReport }]} />
    )

    expect(screen.getByText(/1/)).toBeInTheDocument()
    expect(screen.getByText(/需改进/)).toBeInTheDocument()
  })

  it('opens drawer on summary click and shows issue details', () => {
    render(
      <AuditReportPanel reports={[{ round: 1, report: sampleReport }]} />
    )

    fireEvent.click(screen.getByRole('button', { name: /查看审核报告详情/ }))
    expect(screen.getByText('Factual error')).toBeInTheDocument()
    expect(screen.getByText('Missing example')).toBeInTheDocument()
    expect(screen.getByText('Correct the date')).toBeInTheDocument()
    expect(screen.getByText('Add a code sample')).toBeInTheDocument()
  })

  it('shows severity badges in drawer', () => {
    render(
      <AuditReportPanel reports={[{ round: 1, report: sampleReport }]} />
    )

    fireEvent.click(screen.getByRole('button', { name: /查看审核报告详情/ }))
    expect(screen.getByText('高')).toBeInTheDocument()
    expect(screen.getByText('低')).toBeInTheDocument()
  })

  it('renders pass verdict', () => {
    const passReport: AuditReport = {
      issues: [],
      overall_score: 9,
      verdict: 'pass',
    }

    render(
      <AuditReportPanel reports={[{ round: 2, report: passReport }]} />
    )

    expect(screen.getByText(/通过/)).toBeInTheDocument()
  })

  it('renders multiple rounds with tabs in drawer', () => {
    const passReport: AuditReport = {
      issues: [],
      overall_score: 9,
      verdict: 'pass',
    }

    render(
      <AuditReportPanel reports={[
        { round: 1, report: sampleReport },
        { round: 2, report: passReport },
      ]} />
    )

    expect(screen.getByText(/2/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /查看审核报告详情/ }))
    expect(screen.getByText(/第1轮/)).toBeInTheDocument()
    expect(screen.getByText(/第2轮/)).toBeInTheDocument()
  })
})
