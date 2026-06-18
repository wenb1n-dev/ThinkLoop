import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import ChatWindow from '../ChatWindow'

const MODELS = [
  { id: 'kimi', name: 'Kimi', baseURL: '', apiKey: '', model: '' },
  { id: 'qianwen', name: '千问', baseURL: '', apiKey: '', model: '' },
]

const DEFAULT_AUDIT_PROMPTS = [
  { id: 'default', name: '默认模版', prompt: '审核内容：{{TEXT}}' },
]

describe('ChatWindow', () => {
  const defaultProps = {
    sessionId: 'test-1',
    messages: [
      { role: 'user' as const, content: 'Hello' },
      { role: 'assistant' as const, content: 'Hi there!' },
    ],
    onSend: () => {},
    disabled: false,
    executorModel: 'kimi',
    auditorModel: 'qianwen',
    reflectionEnabled: true,
    onReflectionToggle: () => {},
    auditPrompts: DEFAULT_AUDIT_PROMPTS,
    currentAuditPromptId: 'default',
    onAuditPromptChange: () => {},
    onExecutorModelChange: () => {},
    onAuditorModelChange: () => {},
    models: MODELS,
  }

  it('renders existing messages', () => {
    render(<ChatWindow {...defaultProps} />)
    expect(screen.getByText('Hello')).toBeInTheDocument()
    expect(screen.getByText('Hi there!')).toBeInTheDocument()
  })

  it('renders empty state when no messages', () => {
    render(<ChatWindow {...defaultProps} messages={[]} />)
    expect(screen.queryByText('Hello')).not.toBeInTheDocument()
  })

  it('calls onSend when button is clicked', () => {
    const onSend = vi.fn()
    render(<ChatWindow {...defaultProps} onSend={onSend} />)

    const input = screen.getByPlaceholderText('输入消息... (Enter 发送，Shift+Enter 换行)')
    fireEvent.change(input, { target: { value: 'Test message' } })
    fireEvent.click(screen.getByText('发送'))

    expect(onSend).toHaveBeenCalledWith('Test message')
  })

  it('disables input when disabled prop is true', () => {
    render(<ChatWindow {...defaultProps} disabled={true} />)
    expect(screen.getByPlaceholderText('输入消息... (Enter 发送，Shift+Enter 换行)')).toBeDisabled()
    expect(screen.getByText('发送')).toBeDisabled()
  })

  it('shows warning and blocks send when reflection is on but auditor model is empty', () => {
    const onSend = vi.fn()
    render(<ChatWindow {...defaultProps} onSend={onSend} auditorModel="" reflectionEnabled={true} />)

    const input = screen.getByPlaceholderText('输入消息... (Enter 发送，Shift+Enter 换行)')
    fireEvent.change(input, { target: { value: 'hi' } })
    fireEvent.click(screen.getByText('发送'))

    expect(onSend).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(/审核模型/)
  })

  it('shows warning when both models are empty', () => {
    const onSend = vi.fn()
    render(<ChatWindow {...defaultProps} onSend={onSend} executorModel="" auditorModel="" reflectionEnabled={true} />)

    const input = screen.getByPlaceholderText('输入消息... (Enter 发送，Shift+Enter 换行)')
    fireEvent.change(input, { target: { value: 'hi' } })
    fireEvent.click(screen.getByText('发送'))

    expect(onSend).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(/执行模型.*审核模型/)
  })

  it('allows send with only executor when reflection mode is off', () => {
    const onSend = vi.fn()
    render(<ChatWindow {...defaultProps} onSend={onSend} auditorModel="" reflectionEnabled={false} />)

    const input = screen.getByPlaceholderText('输入消息... (Enter 发送，Shift+Enter 换行)')
    fireEvent.change(input, { target: { value: 'hi' } })
    fireEvent.click(screen.getByText('发送'))

    expect(onSend).toHaveBeenCalledWith('hi')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('blocks send when executor missing even with reflection off', () => {
    const onSend = vi.fn()
    render(<ChatWindow {...defaultProps} onSend={onSend} executorModel="" reflectionEnabled={false} />)

    const input = screen.getByPlaceholderText('输入消息... (Enter 发送，Shift+Enter 换行)')
    fireEvent.change(input, { target: { value: 'hi' } })
    fireEvent.click(screen.getByText('发送'))

    expect(onSend).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(/执行模型/)
  })
})
