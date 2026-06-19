<img width="1241" height="274" alt="image" src="https://github.com/user-attachments/assets/1af281f9-717a-41bf-aa43-a28db6e13892" />

[![简体中文](https://img.shields.io/badge/简体中文-点击查看-orange)](README.md)
[![English](https://img.shields.io/badge/English-Click-yellow)](README.en.md)

# ThinkLoop · Multi-purpose AI Toolkit

## Design Motivation

### Multi-Model Chat
> Single LLM responses often contain hallucinations, outdated information, or logic gaps. Separating the executor and auditor roles significantly reduces factual errors and improves content completeness.

### Translation
> Frustrated by ad-filled translation services and VIP-gated features like image translation, I built the **Translate** tab to achieve translation freedom through vision models.

### Prompt Management
> Having to rewrite prompts from scratch every time was tedious. So I built a prompt template manager that supports creating templates, editing on the fly, and one-click copying — just fill in the task content and copy.

Thus a multi-purpose AI toolkit combining **Audit-Reflect Chat**, **AI Translation**, and **Prompt Management** was born. All features are powered by configurable OpenAI-compatible APIs, supporting any compatible LLM backend.

---

## Feature Overview

| Feature | Description | Core Technology |
|---------|-------------|-----------------|
| **Audit-Reflect Chat** | Dual-model cross-examination with separate executor and auditor roles, automatic iterative reflection | WebSocket streaming, structured audit protocol |
| **AI Translation** | Text + image translation, file upload, multi-direction language selection | Independent API config, AES-GCM encrypted storage |
| **Prompt Management** | Reusable prompt snippets with create, edit, copy, and delete | Persistent JSON file, search/filter |

---

## Feature 1: Audit-Reflect Chat
<img width="1850" height="954" alt="image" src="https://github.com/user-attachments/assets/8a953bd8-e309-4806-809c-038c58e314f3" />

### Core Flow

When one model's answer isn't good enough, another model critiques it and suggests improvements, then the first model revises based on the audit feedback — repeated for a configurable number of cycles to produce a cross-validated final answer.

```
User asks → [Executor] generates answer → [Auditor] evaluates
  → verdict=pass → output directly
  → needs_improvement → Executor reflects & improves → re-audit (loop)
  → reaches maxCycles → output final result
```

### Key Features

- **Multi-model cross-audit**: Configure any OpenAI-compatible model as Executor/Auditor via `models.json`
- **Configurable reflection rounds**: Default 2, adjustable 1-5; auto-short-circuit on pass
- **Structured audit reports**: Each round outputs issues / overall_score / verdict
- **Multi-window parallel chat**: Multiple concurrent sessions in the sidebar, each with independent model selection
- **Template system**: Save "agent prompt + audit prompt" pairs for one-click reuse
- **Streaming rendering**: WebSocket event-driven, per-phase push + Markdown code highlighting
- **Reflection toggle**: Disable for simple single-turn Q&A

### Usage

1. Click **+** in the sidebar to create a new session
2. Select a template (provides preset agent + audit prompts)
3. Optionally override executor/auditor models per session
4. Type a message and send; the audit-reflect cycle runs automatically
5. Expand "Audit Report" below each reply to view per-round scores and issue details

### Settings Panel

Accessible from the sidebar footer:

- **Cycle count**: Number of audit/reflection rounds (1-5)
- **Model roles**: Global executor/auditor model selection
- **LLM config**: Add, edit, delete model configurations (API keys masked server-side)
- **Template management**: Create, edit, delete audit templates

---

## Feature 2: AI Translation

<img width="1856" height="966" alt="image" src="https://github.com/user-attachments/assets/89dd9c05-a1a7-41f0-9186-3534dba20e43" />


### Key Features

- **Text translation**: Chinese / English bidirectional with auto-detect source language
- **Image translation**: Upload or drag-and-drop images; extract and translate text using multimodal models
- **File upload**: Supports .txt, .md, .json, .html, .xml, .csv and other text formats
- **Independent API config**: Translation has its own LLM configuration (separate from chat); API keys encrypted with AES-GCM and stored in localStorage
- **Paste/drag-and-drop**: Image area supports clipboard paste and drag-and-drop upload

### Usage

1. Switch to Translate mode via the top navigation
2. Select source and target language (Chinese / English)
3. In text mode, type or paste content to translate (or upload a file)
4. In image mode, drag-and-drop, paste, or click to upload an image
5. Click the translate button; results appear in the right panel
6. Click the copy button to copy the translation result

### Security Note

Translation API keys are encrypted using the Web Crypto API (AES-GCM) before being stored in `localStorage`. The encryption key is never persisted to disk. Every read/write operation goes through encryption/decryption.

---

## Feature 3: Prompt Management
<img width="1856" height="713" alt="image" src="https://github.com/user-attachments/assets/2528569d-7ae1-47e5-a43c-875d5dea4312" />



### Key Features

- **Prompt editor**: Centralized editor supporting create, edit, and delete
- **Search/filter**: Real-time search by name
- **One-click copy**: Quickly copy prompt content
- **Duplicate**: Create variants from existing prompts
- **Persistent storage**: All prompts saved in `prompts.json`, retained across restarts

### Usage

1. Switch to Prompt Management mode via the top navigation
2. Left panel lists all prompts with search support
3. Click **+** to create a new prompt; it is auto-selected in the list
4. Right panel allows editing name and content
5. The **⋯** menu on each prompt supports duplicate and delete
6. Click "Save" after editing

---

## Quick Start

### 1. Install

```bash
npm install
```

### 2. Configure Models

Create `models.json` in the project root (already in `.gitignore`):

```json
[
  {
    "id": "my-executor",
    "name": "GPT-4o",
    "baseURL": "https://api.openai.com/v1",
    "apiKey": "sk-xxx",
    "model": "gpt-4o"
  },
  {
    "id": "my-auditor",
    "name": "Claude Sonnet",
    "baseURL": "https://api.anthropic.com/v1",
    "apiKey": "sk-xxx",
    "model": "claude-sonnet-4"
  }
]
```

Each entry corresponds to an OpenAI-compatible API (`POST /v1/chat/completions`). At least 1 model is needed to run chat. Translation has its own API config set in the Translate page.

Supports any OpenAI-compatible service: OpenAI, Anthropic, Google, local llama.cpp / Ollama / vLLM / LM Studio, etc.

### 3. Start

```bash
npm run dev
```

Starts the backend (`localhost:3001`) and frontend (`localhost:5173`) concurrently.

### 4. Standalone / Stop

```bash
npm run dev:backend   # backend only (tsx watch)
npm run dev:frontend  # frontend only (vite)
npm run build         # production build
npm run stop          # stop dev processes
```

---

## Project Structure

```
chat_agent/
├── models.json                     # [Secure] Model config (chat)
├── templates.json                  # Runtime-persisted user templates
├── prompts.json                    # Runtime-persisted prompts
├── src/
│   ├── shared/
│   │   └── types.ts                # Shared WebSocket / business types
│   ├── backend/
│   │   ├── index.ts                # Backend entry
│   │   ├── server.ts               # Express + WebSocketServer routes
│   │   ├── api-provider.ts         # OpenAI-compatible API client abstraction
│   │   ├── session/
│   │   │   ├── session-manager.ts  # In-memory session management
│   │   │   └── types.ts
│   │   ├── cycle/
│   │   │   ├── cycle-orchestrator.ts # Audit-reflect state machine (AsyncGenerator)
│   │   │   └── retry.ts            # API call auto-retry
│   │   ├── audit/
│   │   │   └── audit-protocol.ts   # Audit prompt templates + report parser
│   │   ├── prompt/
│   │   │   └── prompt-manager.ts   # Prompt persistence
│   │   ├── template/
│   │   │   └── template-manager.ts # Template persistence (templates.json)
│   │   └── __tests__/
│   ├── frontend/
│   │   ├── main.tsx
│   │   ├── App.tsx                 # Top-level state + WS events + routing
│   │   ├── Sidebar.tsx             # Session list + search
│   │   ├── ChatWindow.tsx          # Message stream + input toolbar
│   │   ├── SettingsPanel.tsx       # Global settings modal
│   │   ├── NewDialogModal.tsx      # New session dialog
│   │   ├── ProgressIndicator.tsx   # Cycle phase progress
│   │   ├── AuditReportPanel.tsx    # Per-round audit report UI
│   │   ├── TranslationTab.tsx      # [Translate] Text + image translation
│   │   ├── PromptTools.tsx         # [Prompts] Editor
│   │   ├── TemplateManager.tsx     # Standalone template management
│   │   ├── useWebSocket.ts         # WebSocket hook (auto-reconnect)
│   │   ├── crypto-storage.ts       # AES-GCM encrypted storage
│   │   ├── i18n.tsx                # Internationalization (zh/en)
│   │   ├── index.css               # Global styles
│   │   └── __tests__/
│   └── backend/
│       └── __tests__/
├── docs/
│   ├── adr/                        # Architecture Decision Records
│   └── agents/                     # Internal conventions
├── package.json
├── vite.config.ts
├── tsconfig.json / tsconfig.backend.json
├── CONTEXT.md
├── README.md
└── README.en.md
```

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React 19 + Vite 6 + TypeScript 5 |
| Rendering | react-markdown + rehype-highlight + remark-gfm |
| Backend | Node.js + Express + ws (WebSocket) |
| Model API | OpenAI-compatible (`POST /v1/chat/completions`) |
| Persistence | localStorage (sessions/translate config) + JSON files (templates/prompts) |
| Encryption | Web Crypto API (AES-GCM) |
| Testing | Vitest + @testing-library/react + jsdom |

---

## Security

### API Key Protection
- **Server-side masking** — API keys sent to the client are automatically replaced with `********`
- **Encrypted storage** — Translate API keys encrypted with AES-GCM before localStorage
- **One-time input** — Password-type input fields; focusing clears the masked value

---

## WebSocket Protocol (Chat)

### Client → Server

| type | Description |
|------|-------------|
| `ping` | Heartbeat |
| `session:list` | Fetch server-side session list |
| `session:create` | Create new session |
| `session:close` | Close session |
| `chat:message` | Send message (includes context restore) |
| `config:update` | Update global config |
| `config:save-models` | Save model config to file |
| `template:create / update / delete / list` | Template CRUD |
| `prompt:create / update / delete / list` | Prompt CRUD |

### Server → Client

| type | Description |
|------|-------------|
| `config:updated` | Current global config (includes model list) |
| `session:*` | Session lifecycle events |
| `template:*` / `prompt:*` | Template/prompt change notifications |
| `cycle:start` | Cycle started |
| `executor:*` | Executor phases (generating / streaming / response / complete) |
| `audit:*` | Audit progress and results |
| `reflection:*` | Reflection phase |
| `cycle:complete` | Cycle complete, includes final answer and all round details |
| `cycle:error` | Error notification |

### Audit Report Structure

```json
{
  "issues": [
    {
      "severity": "high",
      "description": "Factual error: ...",
      "suggestion": "Should be ..."
    }
  ],
  "overall_score": 7,
  "verdict": "needs_improvement"
}
```

---

## Testing

```bash
npm test              # Run once
npm run test:watch    # Watch mode
```

---

## FAQ

**Q: Do all three features share the same API keys?**
A: No. Chat and Translation use independent API configurations. Chat models are configured in `models.json`; Translation models are configured in the Translate settings panel (keys are encrypted).

**Q: Is chat history preserved after a server restart?**
A: Session history is restored via `conversationHistory`. When the frontend sends a message after reconnect, it includes the history so the model can continue the context.

**Q: Which models does Translation support?**
A: Any OpenAI-compatible model. Image translation requires a multimodal model (e.g., GPT-4o, Claude 3.5 Sonnet).

**Q: What's the difference between prompts and templates?**
A: Templates are used for the Chat feature and contain an "agent prompt + audit prompt" pair. Prompts are standalone text snippets for quickly inserting preset content anywhere. They are independent of each other.

**Q: Why do reflection rounds sometimes stop early?**
A: When the audit verdict is `pass`, the cycle short-circuits — this is by design. If the content already meets the standard, remaining reflection rounds are skipped to save compute.

---

## License

MIT
