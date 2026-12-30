import { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { MemoryItem } from '../types';
import * as api from '../api';

interface MemoryModalProps {
  open: boolean;
  onClose: () => void;
  onMemoriesChange: (count: number) => void;
}

const CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'preference', label: 'Предпочтение' },
  { id: 'profile', label: 'О себе' },
  { id: 'goal', label: 'Цель' },
  { id: 'context', label: 'Контекст' },
];

export function MemoryModal({ open, onClose, onMemoriesChange }: MemoryModalProps) {
  const [items, setItems] = useState<MemoryItem[]>([]);
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('preference');
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await api.fetchMemories();
      setItems(data.memories);
      onMemoriesChange(data.memories.filter((m) => m.active).length);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) load();
  }, [open]);

  if (!open) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    await api.createMemory(content.trim(), category);
    setContent('');
    await load();
  };

  const handleToggle = async (m: MemoryItem) => {
    await api.patchMemory(m.id, { active: !m.active });
    await load();
  };

  const handleDelete = async (id: string) => {
    await api.removeMemory(id);
    await load();
  };

  const handleClear = async () => {
    await api.clearAllMemories();
    await load();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Память"
    >
      <div className="flex max-h-[82vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg)] shadow-2xl">
        <div className="flex items-start justify-between border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text)]">Память</h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              То, что INDEXITY AI учитывает в диалоге. Можно также написать в чате «Запомни, что…».
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleAdd} className="border-b border-[var(--border)] p-4">
          <div className="flex flex-wrap gap-2">
            <input
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Например: отвечай кратко и с примерами"
              className="flex-1 min-w-[200px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-xs text-[var(--text)] focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={!content.trim()}
              className="inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-35 cursor-pointer"
              style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Добавить</span>
            </button>
          </div>
        </form>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {loading ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">Загрузка…</div>
          ) : items.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-muted)]">
              Пока ничего не сохранено.
            </div>
          ) : (
            items.map((m) => (
              <div
                key={m.id}
                className={`flex items-start justify-between gap-3 rounded-xl border border-[var(--border)] px-3.5 py-2.5 ${
                  m.active ? 'bg-[var(--surface)]/50' : 'opacity-50'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-[var(--text)]">{m.content}</div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {CATEGORIES.find((c) => c.id === m.category)?.label || m.category}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="checkbox"
                    checked={m.active}
                    onChange={() => handleToggle(m)}
                    className="cursor-pointer accent-[var(--text)]"
                  />
                  <button
                    type="button"
                    onClick={() => handleDelete(m.id)}
                    className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                    title="Удалить"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="flex items-center justify-between border-t border-[var(--border)] px-5 py-3">
            <span className="text-xs text-[var(--text-muted)]">
              Активно: {items.filter((i) => i.active).length}
            </span>
            <button
              type="button"
              onClick={handleClear}
              className="text-xs text-[var(--danger)] hover:underline cursor-pointer"
            >
              Очистить всё
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
