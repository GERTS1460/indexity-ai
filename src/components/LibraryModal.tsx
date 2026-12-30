import { useEffect, useState } from 'react';
import { BookOpen, ExternalLink, Pin, X } from 'lucide-react';
import type { PinnedMessage, SourceItem } from '../types';
import * as api from '../api';

interface LibraryModalProps {
  open: boolean;
  onClose: () => void;
  onOpenConversation?: (conversationId: string) => void;
  onUnpin?: (messageId: string) => void;
}

export function LibraryModal({ open, onClose, onOpenConversation, onUnpin }: LibraryModalProps) {
  const [tab, setTab] = useState<'articles' | 'pins'>('articles');
  const [items, setItems] = useState<SourceItem[]>([]);
  const [pins, setPins] = useState<PinnedMessage[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [lib, p] = await Promise.all([api.fetchLibrary(), api.fetchPins()]);
      setItems(lib.items);
      setPins(p.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) load();
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Библиотека"
    >
      <div className="flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--card-bg)] shadow-2xl">
        <div className="flex items-start justify-between border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--text)]">
              <BookOpen className="h-4 w-4 text-[var(--text-secondary)]" />
              <span>Библиотека</span>
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Прочитанные статьи и закреплённые ответы из всех диалогов.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 border-b border-[var(--border)] px-5 py-2">
          <button
            type="button"
            onClick={() => setTab('articles')}
            className={`rounded-lg px-3 py-1 text-xs font-medium transition cursor-pointer ${
              tab === 'articles'
                ? 'bg-[var(--surface)] text-[var(--text)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            Статьи ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('pins')}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-medium transition cursor-pointer ${
              tab === 'pins'
                ? 'bg-[var(--surface)] text-[var(--text)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            <Pin className="h-3 w-3" />
            <span>Закреплённые ({pins.length})</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {loading ? (
            <div className="py-10 text-center text-xs text-[var(--text-muted)]">Загрузка…</div>
          ) : tab === 'articles' ? (
            items.length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                Пока нет прочитанных статей. Задайте вопрос в режиме «Умный» или «Суперумный».
              </div>
            ) : (
              items.map((item, idx) => (
                <a
                  key={`${item.url}-${idx}`}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 transition hover:bg-[var(--surface-hover)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-[var(--text)]">{item.title}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  </div>
                  {item.snippet && (
                    <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">{item.snippet}</p>
                  )}
                  <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                    <span>{item.provider}</span>
                    {item.isFullArticle && (
                      <span className="rounded bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text)]">
                        Полная статья{item.charCount ? ` · ${Math.round(item.charCount / 100) / 10} тыс. зн.` : ''}
                      </span>
                    )}
                  </div>
                </a>
              ))
            )
          ) : pins.length === 0 ? (
            <div className="py-12 text-center text-xs text-[var(--text-muted)]">
              Пока нет закреплённых сообщений. Нажмите «Закрепить» под любым ответом.
            </div>
          ) : (
            pins.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenConversation?.(p.conversationId);
                      onClose();
                    }}
                    className="truncate font-medium text-[var(--text)] hover:underline cursor-pointer"
                  >
                    {p.conversationTitle}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.togglePin(p.id);
                      onUnpin?.(p.id);
                      load();
                    }}
                    className="shrink-0 text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                  >
                    Открепить
                  </button>
                </div>
                <div className="line-clamp-4 whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-secondary)]">
                  {p.content}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
