import { describe, it, expect } from 'vitest'
import { createApiExecutor, createApiAuditor } from '../api-provider'
import type { ExecutorProvider, AuditorProvider } from '../api-provider'

const MOCK_CONFIG = { baseURL: 'http://localhost:9999/v1', apiKey: 'test-key', model: 'test-model' }

describe('createApiExecutor', () => {
  it('returns an ExecutorProvider with the given id', () => {
    const executor = createApiExecutor(MOCK_CONFIG, 'test-model')
    expect(executor.id).toBe('test-model')
  })
})

describe('createApiAuditor', () => {
  it('returns an AuditorProvider with the given id', () => {
    const auditor = createApiAuditor(MOCK_CONFIG, 'test-model')
    expect(auditor.id).toBe('test-model')
  })
})
