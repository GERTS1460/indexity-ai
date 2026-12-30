import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Pin,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ChatMessage, ThemeColor } from '../types';
import { MarkdownView } from './MarkdownView';
import { formatLatency, IndexityMark, useCopyText } from './Logo';

interface MessageItemProps {
  message: ChatMessage;
  themeColor: ThemeColor;
  isBusy: boolean;
  isPinned: boolean;
  onExplainSimple: (messageId: string) => void;
  onTogglePin: (messageId: string) => void;
  onDeleteMemory: (memoryId: string) => void;
}

export function MessageItem({
  message,
  themeColor,
  isBusy,
  isPinned,
  onExplainSimple,
  onTogglePin,
  onDeleteMemory,
}: MessageItemProps) {
  const { copied, copy } = useCopyText();
  const [showThoughts, setShowThoughts] = useState(false);
  const [showSources, setShowSources] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [memoryRemoved, setMemoryRemoved] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const toggleSpeak = () => {
    if (!('speechSynthesis' in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const plain = message.content
      .replace(/```[\s\S]*?```/g, ' блок кода ')
      .replace(/[#*_`>\[\]]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const utter = new SpeechSynthesisUtterance(plain);
    utter.lang = 'ru-RU';
    utter.rate = 1.02;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const downloadMarkdown = () => {
    const blob = new Blob([message.content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `indexity-note-${message.id.slice(0, 6)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (message.role === 'user') {
    return (
      <div className="flex justify-end animate-fade-in">
        <div className="max-w-[82%] space-y-2 sm:max-w-[72%]">
          {message.images && message.images.length > 0 && (
            <div className="flex flex-wrap justify-end gap-2">
              {message.images.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setLightboxUrl(img.dataUrl)}
                  className="overflow-hidden rounded-xl border border-[var(--border)] cursor-pointer"
                >
                  <img src={img.dataUrl} alt={img.name} className="h-32 max-w-[200px] object-cover" />
                </button>
              ))}
            </div>
          )}
          <div
            className="rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed text-[var(--text)]"
            style={{ background: 'var(--user-bubble)' }}
          >
            <div className="whitespace-pre-wrap break-words">{message.content}</div>
          </div>
        </div>

        {lightboxUrl && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6"
            onClick={() => setLightboxUrl(null)}
          >
            <img
              src={lightboxUrl}
              alt="Просмотр"
              className="max-h-[90vh] max-w-[90vw] rounded-xl shadow-xl"
            />
          </div>
        )}
      </div>
    );
  }

  const thoughts = message.meta?.thoughts || [];
  const savedMemory = message.meta?.savedMemory;
  const elapsed = formatLatency(message.meta?.elapsedMs);
  const fullArticlesCount = (message.sources || []).filter((s) => s.isFullArticle).length;

  return (
    <div className="flex items-start gap-3 animate-fade-in">
      <div className="mt-1 shrink-0">
        <IndexityMark size={20} color={themeColor} />
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        {savedMemory && !memoryRemoved && (
          <div className="inline-flex items-center gap-2 rounded-md bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text-secondary)]">
            <span>
              Запомнил: <strong className="font-medium text-[var(--text)]">{savedMemory.content}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                onDeleteMemory(savedMemory.id);
                setMemoryRemoved(true);
              }}
              className="text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
              title="Удалить"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        )}

        {thoughts.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setShowThoughts((v) => !v)}
              className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] transition hover:text-[var(--text-secondary)] cursor-pointer"
            >
              {showThoughts ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              <span>
                Ход мыслей{elapsed ? ` · ${elapsed}` : ''}
                {fullArticlesCount > 0 ? ` · статей: ${fullArticlesCount}` : ''}
                {message.meta?.mode === 'code' && message.meta.codeLanguage
                  ? ` · ${message.meta.codeLanguage}`
                  : ''}
              </span>
            </button>
            {showThoughts && (
              <div className="mt-1.5 border-l border-[var(--border-strong)] pl-3 space-y-1 text-xs leading-relaxed text-[var(--text-muted)]">
                {thoughts.map((t, idx) => (
                  <div key={idx}>{t}</div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="text-[var(--text)]">
          <MarkdownView content={message.content} />
        </div>

        {/* Generated images inside assistant response */}
        {message.images && message.images.length > 0 && (
          <div className="flex flex-wrap gap-3 pt-1">
            {message.images.map((img, idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--card-bg)]"
              >
                <img
                  src={img.dataUrl}
                  alt={img.name}
                  onClick={() => setLightboxUrl(img.dataUrl)}
                  className="max-h-[380px] max-w-full cursor-pointer object-contain"
                />
                <div className="flex items-center justify-end border-t border-[var(--border)] px-3 py-1.5">
                  <a
                    href={img.dataUrl}
                    download={img.name || 'indexity-image.png'}
                    className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text)]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Скачать</span>
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1 pt-0.5 text-xs text-[var(--text-muted)]">
          <button
            type="button"
            onClick={() => copy(message.content)}
            className="inline-flex items-center gap-1 rounded px-1.5 py-1 transition hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
            title="Копировать"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Скопировано' : 'Копировать'}</span>
          </button>

          <button
            type="button"
            onClick={toggleSpeak}
            className={`inline-flex items-center gap-1 rounded px-1.5 py-1 transition hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer ${
              speaking ? 'font-medium text-[var(--accent)]' : ''
            }`}
            title={speaking ? 'Остановить озвучку' : 'Озвучить ответ'}
          >
            {speaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            <span>{speaking ? 'Стоп' : 'Озвучить'}</span>
          </button>

          <button
            type="button"
            onClick={() => onTogglePin(message.id)}
            className={`inline-flex items-center gap-1 rounded px-1.5 py-1 transition hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer ${
              isPinned ? 'font-medium text-[var(--accent)]' : ''
            }`}
            title={isPinned ? 'Открепить' : 'Закрепить в библиотеке'}
          >
            <Pin className={`h-3.5 w-3.5 ${isPinned ? 'fill-current' : ''}`} />
            <span>{isPinned ? 'Закреплено' : 'Закрепить'}</span>
          </button>

          <button
            type="button"
            onClick={downloadMarkdown}
            className="inline-flex items-center gap-1 rounded px-1.5 py-1 transition hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
            title="Сохранить ответ в файл .md"
          >
            <Download className="h-3.5 w-3.5" />
            <span>.md</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => onExplainSimple(message.id)}
            className="rounded px-2 py-1 transition hover:bg-[var(--simple-soft)] hover:text-[var(--simple-text)] disabled:opacity-40 cursor-pointer"
          >
            Объяснить на пальцах
          </button>

          {message.sources && message.sources.length > 0 && (
            <button
              type="button"
              onClick={() => setShowSources((v) => !v)}
              className="rounded px-2 py-1 transition hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
            >
              Источники ({message.sources.length})
            </button>
          )}
        </div>

        {showSources && message.sources && message.sources.length > 0 && (
          <div className="grid gap-1.5 pt-1 sm:grid-cols-2">
            {message.sources.map((src, i) => (
              <a
                key={`${src.url}-${i}`}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--card-bg)] px-3 py-2 text-xs transition hover:bg-[var(--surface-hover)]"
              >
                <span className="mt-0.5 text-[10px] text-[var(--text-muted)]">{i + 1}.</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1 font-medium text-[var(--text)]">
                    <span className="truncate">{src.title}</span>
                    <ExternalLink className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {src.provider}
                    {src.isFullArticle && src.charCount
                      ? ` · полная статья (${Math.round(src.charCount / 100) / 10} тыс. зн.)`
                      : ''}
                  </div>
                </div>
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
