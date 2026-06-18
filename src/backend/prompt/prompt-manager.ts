import fs from 'fs'
import type { PromptItem } from '../../shared/types'

let idCounter = 0

interface StorageData {
  prompts: PromptItem[]
}

export interface PromptManager {
  list(): PromptItem[]
  get(id: string): PromptItem | null
  create(data: { name: string; content: string }): PromptItem
  update(id: string, data: { name?: string; content?: string }): PromptItem | null
  delete(id: string): boolean
}

export function createPromptManager(opts: { storagePath: string }): PromptManager {
  let data: StorageData = { prompts: [] }

  if (fs.existsSync(opts.storagePath)) {
    try {
      data = JSON.parse(fs.readFileSync(opts.storagePath, 'utf-8'))
    } catch { /* ignore */ }
  }

  function save() {
    try {
      fs.writeFileSync(opts.storagePath, JSON.stringify(data, null, 2))
    } catch { /* ignore */ }
  }

  return {
    list() {
      return data.prompts
    },
    get(id: string) {
      return data.prompts.find(p => p.id === id) ?? null
    },
    create(input: { name: string; content: string }) {
      const now = Date.now()
      const item: PromptItem = {
        id: `prompt_${now}_${++idCounter}`,
        name: input.name,
        content: input.content,
        createdAt: now,
        updatedAt: now,
      }
      data.prompts.push(item)
      save()
      return item
    },
    update(id: string, input: { name?: string; content?: string }) {
      const item = data.prompts.find(p => p.id === id)
      if (!item) return null
      if (input.name !== undefined) item.name = input.name
      if (input.content !== undefined) item.content = input.content
      item.updatedAt = Date.now()
      save()
      return item
    },
    delete(id: string) {
      const idx = data.prompts.findIndex(p => p.id === id)
      if (idx === -1) return false
      data.prompts.splice(idx, 1)
      save()
      return true
    },
  }
}
