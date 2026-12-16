# CodeSpace – Online Compiler

A team-ready starter for a browser-based compiler supporting C, C++, Java, Python and C#.

## Stack
- React + Vite + TypeScript
- Monaco Editor
- Express + TypeScript
- Judge0-compatible execution API (optional until configured)

## Requirements
- Node.js 20+
- npm 10+
- A Judge0 CE instance/API for actual code execution

## Run locally

```bash
npm install
cp server/.env.example server/.env
npm run dev
```

On Windows PowerShell, copy the environment template with:

```powershell
Copy-Item server/.env.example server/.env
```

Frontend: http://localhost:5173  
Backend health check: http://localhost:5000/api/health

## Execution setup
Set `JUDGE0_BASE_URL` and, if required by your provider, `JUDGE0_API_KEY` in `server/.env`.
The server sends source code to Judge0 using its submissions API. If no Judge0 URL is configured, the UI still runs and the API returns a clear configuration error.

Never execute submitted source code with `eval`, `child_process`, shell commands or a local compiler in the Express application. Use an isolated sandbox such as Judge0 with network/filesystem/resource restrictions.

## Project structure

```text
codespace-online-compiler/
├── client/                 # React + TypeScript IDE frontend
│   └── src/
│       ├── components/     # Toolbar, LanguageSelector, Editor, InputPanel, OutputPanel, Modals
│       ├── constants/      # Language templates & Monaco editor themes
│       ├── hooks/          # Workspace preferences, keyboard shortcuts, resizable split
│       ├── services/       # Centralized compiler API & snippet storage services
│       ├── types/          # Shared TypeScript interfaces
│       ├── App.tsx
│       ├── main.tsx
│       └── styles.css
├── server/                 # Express API
│   └── src/
│       └── index.ts
├── package.json
└── README.md
```

## Frontend IDE features
- **Monaco Editor** with syntax highlighting for C, C++, Java, Python 3, and C#, custom `CodeSpace Dark` / `VS Code Dark` / `High Contrast` / `Classic Light` themes, cursor indicator, and adjustable font size (`12px`–`24px`).
- **Execution & I/O Console** with separate `Output`, `Compilation Errors`, and `Input (stdin)` tabs, status badge, execution time/memory metrics display (when returned by the API), and clear/copy actions.
- **Workspace Controls** including resizable editor/console split, full-screen editor mode (`F11`), copy source code, default templates with `Reset`, and local Save/Load/Import/Download snippet management.
- **Keyboard Shortcuts**: `Ctrl+Enter` or `F9` (Run), `Ctrl+S` (Save/Load), `Alt+L` (Clear output), `F11` (Full-screen), `Ctrl+=` / `Ctrl+-` (Font size).

## API
- `GET /api/health` – service status
- `GET /api/languages` – supported language definitions
- `POST /api/execute` – submit source code and stdin to Judge0, wait for result, return stdout/stderr/status

Request body:

```json
{
  "language": "python",
  "sourceCode": "print('Hello, world!')",
  "stdin": ""
}
```

## Suggested team split
1. Frontend/editor: editor UX, themes, keyboard shortcuts, responsive layout.
2. Compiler integration: Judge0 configuration, execution lifecycle, timeout/error states.
3. Backend/database: authentication, saved snippets, execution history.
4. QA/documentation: test cases, language compatibility, deployment documentation.

Agree on API contracts before parallel work. Keep each feature on its own Git branch and merge through pull requests.
