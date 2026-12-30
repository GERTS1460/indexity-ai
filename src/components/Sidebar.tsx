import { useState } from 'react';
import {
  BookOpen,
  Brain,
  Check,
  Code2,
  MessageSquare,
  Palette,
  PanelLeft,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { BaseTheme, ConversationSummary, ModeId, ThemeColor } from '../types';
import { THEME_COLORS, ThemePopover } from './ThemePopover';

interface SidebarProps {
  conversations: ConversationSummary[];
  activeId: string | null;
  mode: ModeId;
  memoryCount: number;
  searchQuery: string;
  baseTheme: BaseTheme;
  themeColor: ThemeColor;
  isOpen: boolean;
  onCloseMobile: () => void;
  onCollapseDesktop: () => void;
  onSearchChange: (q: string) => void;
  onNewChat: (presetMode?: ModeId) => void;
  onSelectChat: (id: string) => void;
  onRenameChat: (id: string, title: string) => void;
  onDeleteChat: (id: string) => void;
  onToggleWorkspaceMode: (m: 'chat' | 'code') => void;
  onOpenLibrary: () => void;
  onOpenMemory: () => void;
  onChangeBaseTheme: (b: BaseTheme) => void;
  onChangeThemeColor: (c: ThemeColor) => void;
}

export function Sidebar({
  conversations,
  activeId,
  mode,
  memoryCount,
  searchQuery,
  baseTheme,
  themeColor,
  isOpen,
  onCloseMobile,
  onCollapseDesktop,
  onSearchChange,
  onNewChat,
  onSelectChat,
  onRenameChat,
  onDeleteChat,
  onToggleWorkspaceMode,
  onOpenLibrary,
  onOpenMemory,
  onChangeBaseTheme,
  onChangeThemeColor,
}: SidebarProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);

  const startRename = (c: ConversationSummary, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(c.id);
    setDraftTitle(c.title);
  };

  const commitRename = () => {
    if (editingId && draftTitle.trim()) {
      onRenameChat(editingId, draftTitle.trim());
    }
    setEditingId(null);
  };

  const isCodeMode = mode === 'code';
  const currentColor = THEME_COLORS.find((t) => t.id === themeColor) || THEME_COLORS[5];

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/25 md:hidden"
          onClick={onCloseMobile}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[256px] shrink-0 flex-col border-r border-[var(--border)] transition-transform duration-200 md:static md:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{ background: 'var(--sidebar)' }}
      >
        {/* Top desktop toolbar: collapse + clean [Chat | </>] switch */}
        <div className="flex items-center justify-between px-3 pt-3 pb-2.5">
          <button
            type="button"
            onClick={() => {
              onCollapseDesktop();
              onCloseMobile();
            }}
            className="rounded-md p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
            title="Скрыть панель"
          >
            <PanelLeft className="h-4 w-4" />
          </button>

          <div
            className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface)]/70 p-0.5"
            role="group"
            aria-label="Чат или Индексити-Код"
          >
            <button
              type="button"
              onClick={() => onToggleWorkspaceMode('chat')}
              title="Обычный чат"
              className={`inline-flex h-6 w-7 items-center justify-center rounded-md transition cursor-pointer ${
                !isCodeMode
                  ? 'bg-[var(--card-bg)] text-[var(--text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onToggleWorkspaceMode('code')}
              title="Индексити-Код"
              className={`inline-flex h-6 w-7 items-center justify-center rounded-md transition cursor-pointer ${
                isCodeMode
                  ? 'bg-[var(--card-bg)] text-[var(--accent-text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Clean flat navigation links */}
        <nav className="space-y-0.5 px-2 pb-2">
          <button
            type="button"
            onClick={() => {
              onNewChat(isCodeMode ? 'code' : 'fast');
              onCloseMobile();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg bg-[var(--surface)] px-2.5 py-1.5 text-[13.5px] font-medium text-[var(--text)] transition hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <Plus className="h-4 w-4 text-[var(--text-secondary)]" />
            <span>Создать</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSearchOpen((v) => !v);
              if (searchOpen) onSearchChange('');
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13.5px] text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
          >
            <Search className="h-4 w-4" />
            <span>Поиск</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenLibrary();
              onCloseMobile();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13.5px] text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
          >
            <BookOpen className="h-4 w-4" />
            <span>Библиотека</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenMemory();
              onCloseMobile();
            }}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[13.5px] text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Brain className="h-4 w-4" />
              <span>Память</span>
            </span>
            {memoryCount > 0 && (
              <span className="text-[11px] text-[var(--text-muted)]">{memoryCount}</span>
            )}
          </button>
        </nav>

        {searchOpen && (
          <div className="px-2.5 pb-2">
            <div className="relative">
              <input
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Найти диалог…"
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--card-bg)] py-1.5 pl-2.5 pr-7 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  onSearchChange('');
                }}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Recent conversations — calm flat text list */}
        <div className="flex-1 overflow-y-auto px-2 pt-2 pb-2">
          <div className="px-2.5 pb-1.5 text-[12px] font-medium text-[var(--text-muted)]">
            Недавние
          </div>

          {conversations.length === 0 ? (
            <div className="px-2.5 py-2 text-[12.5px] text-[var(--text-muted)]">
              {searchQuery ? 'Ничего не найдено' : 'Пока пусто'}
            </div>
          ) : (
            <div className="space-y-0.5">
              {conversations.map((c) => {
                const isActive = c.id === activeId;
                const isEditing = editingId === c.id;
                return (
                  <div
                    key={c.id}
                    onClick={() => {
                      if (!isEditing) {
                        onSelectChat(c.id);
                        onCloseMobile();
                      }
                    }}
                    className={`group flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] transition cursor-pointer ${
                      isActive
                        ? 'bg-[var(--surface)] text-[var(--text)] font-medium'
                        : 'text-[var(--text)]/90 hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex flex-1 items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <input
                          autoFocus
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename();
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          className="w-full rounded border border-[var(--border-strong)] bg-[var(--card-bg)] px-1.5 py-0.5 text-xs text-[var(--text)] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={commitRename}
                          className="p-0.5 text-[var(--text)] cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="flex-1 truncate">{c.title}</span>
                        <div className="hidden items-center gap-0.5 group-hover:flex">
                          <button
                            type="button"
                            onClick={(e) => startRename(c, e)}
                            className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                            title="Переименовать"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteChat(c.id);
                            }}
                            className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                            title="Удалить"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom bar: clean flat user/app identity + color palette picker */}
        <div className="relative flex items-center justify-between border-t border-[var(--border)] px-3 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
              style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              I
            </div>
            <span className="truncate text-[13px] font-medium text-[var(--text)]">INDEXITY</span>
          </div>

          <button
            type="button"
            onClick={() => setThemeOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
            title="Цвет и тема интерфейса"
          >
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ background: currentColor.swatch }}
            />
            <Palette className="h-3.5 w-3.5" />
          </button>

          {themeOpen && (
            <ThemePopover
              position="top"
              baseTheme={baseTheme}
              color={themeColor}
              onChangeBase={onChangeBaseTheme}
              onChangeColor={onChangeThemeColor}
              onClose={() => setThemeOpen(false)}
            />
          )}
        </div>
      </aside>
    </>
  );
}
