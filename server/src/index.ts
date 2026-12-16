import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { authRouter } from './modules/auth/auth.routes.js';
import { programsRouter } from './modules/programs/programs.routes.js';
import { historyRouter } from './modules/history/history.routes.js';
import { sharingRouter } from './modules/sharing/sharing.routes.js';
import { errorHandler } from './middleware/error.middleware.js';

const app = express();
const port = Number(process.env.PORT || 5000);
const judge0BaseUrl = process.env.JUDGE0_BASE_URL?.replace(/\/$/, '');
const pollInterval = Math.max(500, Number(process.env.JUDGE0_POLL_INTERVAL_MS || 1000));
const maxWait = Math.max(5000, Number(process.env.JUDGE0_MAX_WAIT_MS || 15000));

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '100kb' }));
app.use('/api/execute', rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false }));

const languageIds: Record<string, number> = {
  c: 50,       // C (GCC 9.2.0)
  cpp: 54,     // C++ (GCC 9.2.0)
  java: 62,    // Java (OpenJDK 13.0.1)
  python: 71,  // Python (3.8.1)
  csharp: 51,  // C# (Mono 6.6.0.161)
};

app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'codespace-api' }));
app.get('/api/languages', (_req, res) => res.json([
  { id: 'c', name: 'C', judge0Id: languageIds.c },
  { id: 'cpp', name: 'C++', judge0Id: languageIds.cpp },
  { id: 'java', name: 'Java', judge0Id: languageIds.java },
  { id: 'python', name: 'Python 3', judge0Id: languageIds.python },
  { id: 'csharp', name: 'C#', judge0Id: languageIds.csharp },
]));

app.post('/api/execute', async (req, res) => {
  const { language, sourceCode, stdin = '' } = req.body ?? {};
  if (typeof language !== 'string' || !(language in languageIds)) {
    return res.status(400).json({ message: 'Choose a supported language.' });
  }
  if (typeof sourceCode !== 'string' || !sourceCode.trim()) {
    return res.status(400).json({ message: 'Source code cannot be empty.' });
  }
  if (sourceCode.length > 50_000 || typeof stdin !== 'string' || stdin.length > 10_000) {
    return res.status(413).json({ message: 'Code or input exceeds the allowed size.' });
  }
  if (!judge0BaseUrl) {
    return res.status(503).json({ message: 'Compiler is not configured yet. Add JUDGE0_BASE_URL to server/.env.' });
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (process.env.JUDGE0_API_KEY) headers['X-Auth-Token'] = process.env.JUDGE0_API_KEY;

  try {
    const submitResponse = await fetch(`${judge0BaseUrl}/submissions?base64_encoded=false&wait=false`, {
      method: 'POST', headers,
      body: JSON.stringify({ language_id: languageIds[language], source_code: sourceCode, stdin }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!submitResponse.ok) {
      const details = await submitResponse.text();
      return res.status(502).json({ message: `Compiler submission failed (${submitResponse.status}).`, details: details.slice(0, 1000) });
    }
    const submitted = await submitResponse.json() as { token?: string };
    if (!submitted.token) return res.status(502).json({ message: 'Compiler did not return a submission token.' });

    const deadline = Date.now() + maxWait;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, pollInterval));
      const pollResponse = await fetch(`${judge0BaseUrl}/submissions/${encodeURIComponent(submitted.token)}?base64_encoded=false`, {
        headers, signal: AbortSignal.timeout(10_000),
      });
      if (!pollResponse.ok) return res.status(502).json({ message: 'Unable to retrieve compiler result.' });
      const result = await pollResponse.json() as {
        status?: { id?: number; description?: string }; stdout?: string | null;
        stderr?: string | null; compile_output?: string | null; message?: string | null;
      };
      // Judge0 status IDs 1 and 2 mean In Queue and Processing.
      if (result.status?.id && result.status.id > 2) {
        return res.json({
          status: result.status.description || 'Finished', stdout: result.stdout,
          stderr: result.stderr, compileOutput: result.compile_output, message: result.message,
        });
      }
    }
    return res.status(202).json({ status: 'Processing', message: 'Execution is taking longer than expected. Please run again shortly.' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown compiler connection error.';
    return res.status(502).json({ message: `Compiler service error: ${message}` });
  }
});

app.use('/api/auth', authRouter);
app.use('/api/programs', programsRouter);
app.use('/api/history', historyRouter);
app.use('/api', sharingRouter);
app.use(errorHandler);

export { app };

const isDirectExecution = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectExecution && process.env.NODE_ENV !== 'test') {
  app.listen(port, () => console.log(`CodeSpace API running at http://localhost:${port}`));
}
