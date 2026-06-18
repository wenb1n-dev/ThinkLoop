import { useState, useEffect, useCallback, useRef } from 'react'
import type { AuditReport } from '../shared/types'

interface AuditReportEntry {
  round: number
  report: AuditReport
}

interface AuditReportPanelProps {
  reports: AuditReportEntry[]
}

const verdictLabels: Record<string, string> = {
  pass: '通过',
  needs_improvement: '需改进',
}

const severityLabels: Record<string, string> = {
  high: '高',
  medium: '中',
  low: '低',
}

const severityColors: Record<string, string> = {
  high: 'var(--color-error)',
  medium: 'var(--color-warning)',
  low: 'var(--color-success)',
}

function scoreColor(score: number): string {
  if (score >= 9) return 'var(--color-success)'
  if (score >= 5) return 'var(--color-warning)'
  return 'var(--color-error)'
}

/** Compact inline summary bar shown below the AI message */
function SummaryBar({ reports, onClick }: { reports: AuditReportEntry[]; onClick: () => void }) {
  const avgScore = reports.reduce((s, r) => s + r.report.overall_score, 0) / reports.length
  const finalVerdict = reports[reports.length - 1]?.report.verdict ?? 'pass'

  return (
    <button type="button" className="audit-summary-bar" onClick={onClick} aria-label="查看审核报告详情">
      <svg className="audit-summary-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path d="M8 1l2 5h5l-4 3.5 1.5 5L8 11.5 3.5 14.5 5 9.5 1 6h5z" fill="none" stroke="currentColor" strokeWidth="1.2" />
      </svg>
      <span className="audit-summary-label">
        审核报告 <strong>{reports.length}</strong> 轮
      </span>
     {/* <span className="audit-summary-score" style={{ color: scoreColor(avgScore) }}>
        {avgScore.toFixed(1)}
      </span>*/}
      <span className="audit-summary-verdicts">
        {reports.map((r, i) => (
          <span
            key={r.round}
            className={`audit-verdict-chip ${r.report.verdict === 'pass' ? 'is-pass' : 'is-improve'}`}
          >
            {verdictLabels[r.report.verdict]}
          </span>
        ))}
      </span>
      <svg className="audit-summary-chevron" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
        <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )
}

/** Slide-over drawer showing full report details */
function ReportDrawer({
  reports,
  activeRound,
  onRoundChange,
  onClose,
}: {
  reports: AuditReportEntry[]
  activeRound: number
  onRoundChange: (round: number) => void
  onClose: () => void
}) {
  const drawerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const activeReport = reports.find(r => r.round === activeRound)?.report

  return (
    <div className="audit-drawer-overlay" onClick={onClose} aria-hidden="true">
      <div
        ref={drawerRef}
        className="audit-drawer"
        role="dialog"
        aria-label="审核报告详情"
        onClick={e => e.stopPropagation()}
      >
        <div className="audit-drawer-header">
          <span className="audit-drawer-title">审核报告</span>
          <button type="button" className="audit-drawer-close" onClick={onClose} aria-label="关闭">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="audit-drawer-tabs" role="tablist">
          {reports.map(r => (
            <button
              key={r.round}
              type="button"
              role="tab"
              aria-selected={r.round === activeRound}
              className={`audit-drawer-tab ${r.round === activeRound ? 'is-active' : ''}`}
              onClick={() => onRoundChange(r.round)}
            >
              <span className="audit-tab-round">第{r.round}轮</span>
              <span className="audit-tab-score" style={{ color: scoreColor(r.report.overall_score) }}>
                {r.report.overall_score}
              </span>
              <span className={`audit-tab-verdict ${r.report.verdict === 'pass' ? 'is-pass' : 'is-improve'}`}>
                {verdictLabels[r.report.verdict]}
              </span>
            </button>
          ))}
        </div>

        <div className="audit-drawer-body" role="tabpanel">
          {activeReport && (
            <>
              <div className="audit-detail-summary">
                <div className="audit-detail-score-ring" style={{ borderColor: scoreColor(activeReport.overall_score) }}>
                  <span className="audit-detail-score-num" style={{ color: scoreColor(activeReport.overall_score) }}>
                    {activeReport.overall_score}
                  </span>
                </div>
                <div className="audit-detail-meta">
                  <span className={`audit-detail-verdict ${activeReport.verdict === 'pass' ? 'is-pass' : 'is-improve'}`}>
                    {verdictLabels[activeReport.verdict]}
                  </span>
                  <span className="audit-detail-issues">{activeReport.issues.length} 个问题</span>
                </div>
              </div>

              {activeReport.issues.length === 0 ? (
                <div className="audit-detail-empty">未发现问题</div>
              ) : (
                <div className="audit-detail-issues">
                  {activeReport.issues.map((issue, i) => (
                    <div key={i} className="audit-issue-card">
                      <div className="audit-issue-header">
                        <span
                          className="audit-issue-severity"
                          style={{ background: severityColors[issue.severity] }}
                        >
                          {severityLabels[issue.severity]}
                        </span>
                        <span className="audit-issue-index">#{i + 1}</span>
                      </div>
                      <p className="audit-issue-desc">{issue.description}</p>
                      <p className="audit-issue-suggestion">
                        <svg viewBox="0 0 16 16" width="12" height="12" className="audit-suggestion-icon" aria-hidden="true">
                          <path d="M8 2a6 6 0 100 12A6 6 0 008 2zm.5 3v3.5h-3V7h2V5h1zM8 11a.75.75 0 110-1.5.75.75 0 010 1.5z" fill="currentColor" />
                        </svg>
                        {issue.suggestion}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default function AuditReportPanel({ reports }: AuditReportPanelProps) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [activeRound, setActiveRound] = useState(reports[0]?.round ?? 1)

  const handleOpen = useCallback(() => {
    setActiveRound(reports[reports.length - 1]?.round ?? 1)
    setDrawerOpen(true)
  }, [reports])

  const handleClose = useCallback(() => {
    setDrawerOpen(false)
  }, [])

  if (reports.length === 0) return null

  return (
    <>
      <SummaryBar reports={reports} onClick={handleOpen} />
      {drawerOpen && (
        <ReportDrawer
          reports={reports}
          activeRound={activeRound}
          onRoundChange={setActiveRound}
          onClose={handleClose}
        />
      )}
    </>
  )
}
