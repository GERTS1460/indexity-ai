import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy, Download, Maximize2, Minimize2 } from 'lucide-react';

interface Props {
  content: string;
}

const EXT_MAP: Record<string, string> = {
  lua: 'lua',
  luau: 'luau',
  cpp: 'cpp',
  'c++': 'cpp',
  c: 'c',
  cs: 'cs',
  csharp: 'cs',
  python: 'py',
  py: 'py',
  javascript: 'js',
  js: 'js',
  typescript: 'ts',
  ts: 'ts',
  tsx: 'tsx',
  jsx: 'jsx',
  rust: 'rs',
  go: 'go',
  java: 'java',
  kotlin: 'kt',
  swift: 'swift',
  php: 'php',
  sql: 'sql',
  html: 'html',
  css: 'css',
  json: 'json',
  bash: 'sh',
  sh: 'sh',
  powershell: 'ps1',
  ruby: 'rb',
  glsl: 'glsl',
  hlsl: 'hlsl',
};

function CodeBlock({ className, children }: { className?: string; children: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const codeText = String(children || '').replace(/\n$/, '');
  const langMatch = /language-([a-zA-Z0-9+#_-]+)/.exec(className || '');
  const rawLang = (langMatch?.[1] || '').toLowerCase();
  const isText = !rawLang || rawLang === 'text' || rawLang === 'txt' || rawLang === 'md';
  const label = isText ? 'Текст' : rawLang;
  const ext = EXT_MAP[rawLang] || 'txt';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  const handleDownload = () => {
    const blob = new Blob([codeText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `indexity.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className={`my-4 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card-bg)] ${
        expanded ? 'fixed inset-5 z-50 m-0 flex flex-col shadow-xl' : ''
      }`}
    >
      <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--sidebar)] px-3.5 py-1.5 text-xs text-[var(--text-secondary)]">
        <span className="font-mono">{label}</span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Скопировано' : 'Копировать'}</span>
          </button>
          {!isText && (
            <button
              type="button"
              onClick={handleDownload}
              className="rounded p-1 hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
              title={`Скачать .${ext}`}
            >
              <Download className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="rounded p-1 hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
            title={expanded ? 'Свернуть' : 'Развернуть'}
          >
            {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
      <pre
        className={`m-0 overflow-auto p-4 text-[13.5px] leading-relaxed ${
          isText ? 'bg-[var(--card-bg)] text-[var(--text)]' : 'bg-[#191918] text-[#e8e6e1]'
        } ${expanded ? 'flex-1' : 'max-h-[460px]'}`}
      >
        <code
          className={`!bg-transparent !p-0 !text-[inherit] ${
            isText ? 'font-sans whitespace-pre-wrap' : 'font-mono'
          }`}
        >
          {codeText}
        </code>
      </pre>
    </div>
  );
}

export function MarkdownView({ content }: Props) {
  return (
    <div className="indexity-md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a({ href, children }) {
            return (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            );
          },
          pre({ children }) {
            return <>{children}</>;
          },
          code({ className, children, ...props }) {
            const isBlock = Boolean(className) || String(children).includes('\n');
            if (isBlock) {
              return <CodeBlock className={className}>{children}</CodeBlock>;
            }
            return (
              <code className={className} {...props}>
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
