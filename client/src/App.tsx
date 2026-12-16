import { useMemo, useState } from 'react';
import Editor from '@monaco-editor/react';
import { Code2, Play, RotateCcw, Terminal, ChevronDown, CircleHelp } from 'lucide-react';

type Language = 'c' | 'cpp' | 'java' | 'python' | 'csharp';
type RunResult = { status: string; stdout?: string; stderr?: string; compileOutput?: string; message?: string };

const languages: { id: Language; label: string; monaco: string; version: string }[] = [
  { id: 'c', label: 'C', monaco: 'c', version: 'GCC' },
  { id: 'cpp', label: 'C++', monaco: 'cpp', version: 'G++' },
  { id: 'java', label: 'Java', monaco: 'java', version: 'OpenJDK' },
  { id: 'python', label: 'Python 3', monaco: 'python', version: 'Python 3' },
  { id: 'csharp', label: 'C#', monaco: 'csharp', version: '.NET' },
];

const examples: Record<Language, string> = {
  c: '#include <stdio.h>\n\nint main(void) {\n    printf("Hello, CodeSpace!\\n");\n    return 0;\n}',
  cpp: '#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << "Hello, CodeSpace!" << endl;\n    return 0;\n}',
  java: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello, CodeSpace!");\n    }\n}',
  python: 'print("Hello, CodeSpace!")',
  csharp: 'using System;\n\nclass Program {\n    static void Main() {\n        Console.WriteLine("Hello, CodeSpace!");\n    }\n}',
};

export default function App() {
  const [language, setLanguage] = useState<Language>('python');
  const [sourceCode, setSourceCode] = useState(examples.python);
  const [stdin, setStdin] = useState('');
  const [result, setResult] = useState<RunResult | null>(null);
  const [running, setRunning] = useState(false);
  const [activeTab, setActiveTab] = useState<'output' | 'input'>('output');
  const selected = useMemo(() => languages.find((item) => item.id === language)!, [language]);

  function changeLanguage(next: Language) {
    setLanguage(next);
    setSourceCode(examples[next]);
    setResult(null);
  }

  async function runCode() {
    setRunning(true);
    setActiveTab('output');
    setResult(null);
    try {
      const response = await fetch('/api/execute', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language, sourceCode, stdin }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Execution request failed.');
      setResult(data as RunResult);
    } catch (error) {
      setResult({ status: 'Error', message: error instanceof Error ? error.message : 'Unable to reach the server.' });
    } finally { setRunning(false); }
  }

  const output = [result?.stdout, result?.compileOutput, result?.stderr, result?.message].filter(Boolean).join('\n');

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-icon"><Code2 size={19} /></span><span>CodeSpace</span><span className="brand-tag">BETA</span></a>
        <div className="topbar-right"><span className="status-dot" /> Local workspace <button className="icon-button" title="Help"><CircleHelp size={18} /></button></div>
      </header>
      <section className="workspace">
        <div className="toolbar">
          <div className="language-picker-wrap">
            <label htmlFor="language">Language</label>
            <div className="select-wrap"><select id="language" value={language} onChange={(event) => changeLanguage(event.target.value as Language)}>{languages.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select><ChevronDown size={15} /></div>
            <span className="version-label">{selected.version}</span>
          </div>
          <div className="toolbar-actions"><button className="secondary-button" onClick={() => { setSourceCode(examples[language]); setResult(null); }}><RotateCcw size={15} /> Reset</button><button className="run-button" onClick={runCode} disabled={running}><Play size={15} fill="currentColor" /> {running ? 'Running...' : 'Run Code'}</button></div>
        </div>
        <div className="editor-heading"><div><span className="file-dot" /> <span>main.{language === 'python' ? 'py' : language === 'java' ? 'java' : language === 'c' ? 'c' : language === 'cpp' ? 'cpp' : 'cs'}</span></div><span className="editor-hint">{selected.label} · UTF-8</span></div>
        <section className="editor-panel"><Editor height="100%" language={selected.monaco} theme="vs-dark" value={sourceCode} onChange={(value) => setSourceCode(value ?? '')} options={{ minimap: { enabled: false }, fontSize: 14, fontFamily: 'JetBrains Mono, Consolas, monospace', padding: { top: 18 }, scrollBeyondLastLine: false, automaticLayout: true, tabSize: 4, wordWrap: 'on', lineNumbersMinChars: 3, renderLineHighlight: 'all' }} /></section>
        <section className="console-panel">
          <div className="console-tabs"><button className={activeTab === 'output' ? 'console-tab active' : 'console-tab'} onClick={() => setActiveTab('output')}><Terminal size={15} /> Output</button><button className={activeTab === 'input' ? 'console-tab active' : 'console-tab'} onClick={() => setActiveTab('input')}>Input (stdin)</button>{result && <span className="result-status">{result.status}</span>}</div>
          {activeTab === 'input' ? <textarea className="stdin-area" value={stdin} onChange={(event) => setStdin(event.target.value)} placeholder="Enter input for your program here..." spellCheck={false} /> : <pre className="output-area">{running ? 'Running your program...' : output || 'Your program output will appear here.\n\nSelect a language, write some code, and click Run Code.'}</pre>}
        </section>
        <footer className="workspace-footer"><span>CodeSpace Compiler Workspace</span><span>Build something great.</span></footer>
      </section>
    </main>
  );
}
