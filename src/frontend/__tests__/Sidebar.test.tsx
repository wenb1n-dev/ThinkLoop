import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import Sidebar from '../Sidebar'
import { I18nProvider } from '../i18n'

function renderWithI18n(ui: React.ReactElement) {
  return render(<I18nProvider initialLocale="zh">{ui}</I18nProvider>)
}

describe('Sidebar', () => {
  const sessions = [
    { id: 's1', createdAt: 1000, messages: [] },
    { id: 's2', createdAt: 2000, messages: [] },
  ]

  const baseProps = {
    sessions,
    activeSessionId: 's1',
    onSelect: () => {},
    onClose: () => {},
    onCreate: () => {},
    onRename: () => {},
    onPin: () => {},
    onExport: () => {},
  }

  it('renders session list', () => {
    renderWithI18n(<Sidebar {...baseProps} />)
    expect(screen.getByText('刚刚')).toBeInTheDocument()
  })

  it('calls onCreate when + button is clicked', () => {
    const onCreate = vi.fn()
    renderWithI18n(<Sidebar {...baseProps} onCreate={onCreate} />)
    fireEvent.click(screen.getByTitle('新建对话'))
    expect(onCreate).toHaveBeenCalledOnce()
  })

  it('calls onSelect when a session is clicked', () => {
    const onSelect = vi.fn()
    renderWithI18n(<Sidebar {...baseProps} onSelect={onSelect} />)
    fireEvent.click(screen.getByText('刚刚'))
    expect(onSelect).toHaveBeenCalledWith('s2')
  })
})
