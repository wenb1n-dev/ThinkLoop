import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createTemplateManager } from '../template/template-manager'
import fs from 'fs'
import path from 'path'
import os from 'os'

describe('TemplateManager', () => {
  it('lists built-in default template', () => {
    const tm = createTemplateManager({ persist: false })
    const templates = tm.list()
    expect(templates.length).toBeGreaterThanOrEqual(1)
    const defaultTpl = templates.find(t => t.builtIn)
    expect(defaultTpl).toBeDefined()
    expect(defaultTpl!.name).toBe('默认模版')
    expect(defaultTpl!.agentPrompt).toBeTruthy()
    expect(defaultTpl!.auditPrompt).toContain('{{TEXT}}')
  })

  it('creates a custom template', () => {
    const tm = createTemplateManager({ persist: false })
    const tpl = tm.create({
      name: '代码审查',
      agentPrompt: '你是一个代码审查专家',
      auditPrompt: '请审核以下代码：{{TEXT}}',
    })
    expect(tpl.id).toBeTruthy()
    expect(tpl.name).toBe('代码审查')
    expect(tpl.builtIn).toBe(false)
  })

  it('lists custom templates alongside built-in', () => {
    const tm = createTemplateManager({ persist: false })
    tm.create({ name: '代码审查', agentPrompt: '', auditPrompt: '{{TEXT}}' })
    const all = tm.list()
    expect(all.length).toBeGreaterThanOrEqual(2)
  })

  it('gets a template by id', () => {
    const tm = createTemplateManager({ persist: false })
    const created = tm.create({ name: '测试模版', agentPrompt: '', auditPrompt: '{{TEXT}}' })
    const found = tm.get(created.id)
    expect(found).toBeDefined()
    expect(found!.name).toBe('测试模版')
  })

  it('returns undefined for unknown template id', () => {
    const tm = createTemplateManager({ persist: false })
    expect(tm.get('non-existent')).toBeUndefined()
  })

  it('deletes a custom template', () => {
    const tm = createTemplateManager({ persist: false })
    const tpl = tm.create({ name: '临时模版', agentPrompt: '', auditPrompt: '{{TEXT}}' })
    expect(tm.delete(tpl.id)).toBe(true)
    expect(tm.get(tpl.id)).toBeUndefined()
  })

  it('cannot delete built-in template', () => {
    const tm = createTemplateManager({ persist: false })
    const builtIn = tm.list().find(t => t.builtIn)
    expect(tm.delete(builtIn!.id)).toBe(false)
    expect(tm.get(builtIn!.id)).toBeDefined()
  })

  it('updates a custom template', () => {
    const tm = createTemplateManager({ persist: false })
    const tpl = tm.create({ name: '原名称', agentPrompt: '', auditPrompt: '{{TEXT}}' })
    const updated = tm.update(tpl.id, { name: '新名称' })
    expect(updated).toBeDefined()
    expect(updated!.name).toBe('新名称')
    expect(tm.get(tpl.id)!.name).toBe('新名称')
  })

  describe('persistence', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'template-test-'))
    const storagePath = path.join(tmpDir, 'templates.json')

    afterEach(() => {
      try { fs.rmSync(tmpDir, { recursive: true }) } catch {}
    })

    it('persists custom templates to disk', () => {
      const tm = createTemplateManager({ storagePath })
      tm.create({ name: '持久化模版', agentPrompt: '你好', auditPrompt: '审核：{{TEXT}}' })
      expect(fs.existsSync(storagePath)).toBe(true)
      const raw = fs.readFileSync(storagePath, 'utf-8')
      const parsed = JSON.parse(raw)
      expect(parsed.length).toBeGreaterThanOrEqual(1)
      expect(parsed[0].name).toBe('持久化模版')
    })

    it('loads persisted templates from disk', () => {
      const tm = createTemplateManager({ storagePath })
      tm.create({ name: '模版A', agentPrompt: '', auditPrompt: '{{TEXT}}' })
      const tm2 = createTemplateManager({ storagePath })
      const templates = tm2.list()
      expect(templates.find(t => t.name === '模版A')).toBeDefined()
    })

    it('skips persistence when persist: false', () => {
      const tm = createTemplateManager({ storagePath })
      tm.create({ name: '不持久化', agentPrompt: '', auditPrompt: '{{TEXT}}', persist: false })
      const tm2 = createTemplateManager({ storagePath })
      expect(tm2.list().find(t => t.name === '不持久化')).toBeUndefined()
    })
  })
})
