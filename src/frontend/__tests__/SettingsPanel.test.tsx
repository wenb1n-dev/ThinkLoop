import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import SettingsPanel from '../SettingsPanel'

const MODELS = [
  { id: 'kimi', name: 'Kimi', baseURL: '', apiKey: '', model: '' },
  { id: 'qianwen', name: '千问', baseURL: '', apiKey: '', model: '' },
]

const BASE_PROPS = {
  open: true,
  onClose: () => {},
  maxCycles: 3,
  onMaxCyclesChange: () => {},
  executorModel: 'kimi',
  auditorModel: 'qianwen',
  executorModelName: '',
  auditorModelName: '',
  onExecutorModelChange: () => {},
  onAuditorModelChange: () => {},
  onExecutorModelNameChange: () => {},
  onAuditorModelNameChange: () => {},
  templates: [],
  onTemplateCreate: () => {},
  onTemplateUpdate: () => {},
  onTemplateDelete: () => {},
  models: MODELS,
  onModelsSave: () => {},
}

describe('SettingsPanel', () => {
  it('renders cycle count slider', () => {
    render(<SettingsPanel {...BASE_PROPS} maxCycles={2} />)
    expect(screen.getByDisplayValue('2')).toBeInTheDocument()
  })

  it('calls onMaxCyclesChange when slider changes', () => {
    const onChange = vi.fn()
    render(<SettingsPanel {...BASE_PROPS} maxCycles={3} onMaxCyclesChange={onChange} />)
    fireEvent.change(screen.getByDisplayValue('3'), { target: { value: '4' } })
    expect(onChange).toHaveBeenCalledWith(4)
  })
})
