import { useEffect, useRef, useState } from 'react';
import { ArrowDown, Menu, Palette, PanelLeft, Share2 } from 'lucide-react';
import type {
  BaseTheme,
  ChatMessage,
  ConversationSummary,
  ImageAttachment,
  ModeId,
  ThemeColor,
} from './types';
import * as api from './api';
import { Sidebar } from './components/Sidebar';
import { Composer } from './components/Composer';
import { MessageItem } from './components/MessageItem';
import { MemoryModal } from './components/MemoryModal';
import { LibraryModal } from './components/LibraryModal';
import { IndexityMark } from './components/Logo';
import { THEME_COLORS, ThemePopover } from './components/ThemePopover';

export default function App() {
  const [baseTheme, setBaseTheme] = useState<BaseTheme>(() => {
    try {
      return localStorage.getItem('indexity_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [themeColor, setThemeColor] = useState<ThemeColor>(() => {
    try {
      const saved = localStorage.getItem('indexity_color') as ThemeColor | null;
      return THEME_COLORS.some((t) => t.id === saved) ? (saved as ThemeColor) : 'blue';
    } catch {
      return 'blue';
    }
  });

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [headerThemeOpen, setHeaderThemeOpen] = useState(false);
  const [copiedChat, setCopiedChat] = useState(false);

  const [memoryCount, setMemoryCount] = useState(0);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const [mode, setMode] = useState<ModeId>('fast');
  const [codeLanguage, setCodeLanguage] = useState('auto');
  const [simpleExplain, setSimpleExplain] = useState(false);
  const [imageMode, setImageMode] = useState(false);
  const [input, setInput] = useState('');
  const [images, setImages] = useState<ImageAttachment[]>([]);

  const [isLoading, setIsLoading] = useState(false);
  const [stageLabel, setStageLabel] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [showScrollDown, setShowScrollDown] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const scrollAreaRef = useRef<HTMLElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', baseTheme);
    document.documentElement.setAttribute('data-color', themeColor);
    try {
      localStorage.setItem('indexity_theme', baseTheme);
      localStorage.setItem('indexity_color', themeColor);
    } catch {}
  }, [baseTheme, themeColor]);

  useEffect(() => {
    (async () => {
      try {
        const [convs, mems, pins] = await Promise.all([
          api.fetchConversations(),
          api.fetchMemories(),
          api.fetchPins(),
        ]);
        setConversations(convs.conversations);
        setMemoryCount(mems.memories.filter((m) => m.active).length);
        setPinnedIds(pins.ids || []);
      } catch {
        setErrorBanner('Не удалось загрузить историю.');
      }
    })();
  }, []);

  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const convs = await api.fetchConversations(searchQuery);
        setConversations(convs.conversations);
      } catch {}
    }, 200);
    return () => clearTimeout(t);
  }, [searchQuery]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, stageLabel]);

  const handleScroll = () => {
    const el = scrollAreaRef.current;
    if (!el) return;
    setShowScrollDown(el.scrollHeight - el.scrollTop - el.clientHeight > 140);
  };

  const handleNewChat = (presetMode: ModeId = 'fast') => {
    if (isLoading) abortRef.current?.abort();
    setActiveConvId(null);
    setMessages([]);
    setErrorBanner(null);
    setStageLabel(null);
    setMode(presetMode);
    setSimpleExplain(false);
  };

  const handleSelectChat = async (id: string) => {
    if (isLoading) abortRef.current?.abort();
    try {
      const { conversation } = await api.fetchConversation(id);
      setActiveConvId(conversation.id);
      setMessages(conversation.messages);
      setMode(conversation.mode || 'fast');
      setErrorBanner(null);
    } catch {
      setErrorBanner('Не удалось открыть диалог.');
    }
  };

  const handleRenameChat = async (id: string, title: string) => {
    try {
      await api.renameConversation(id, title);
      const { conversations: next } = await api.fetchConversations(searchQuery);
      setConversations(next);
    } catch {}
  };

  const handleDeleteChat = async (id: string) => {
    try {
      await api.deleteConversation(id);
      const { conversations: next } = await api.fetchConversations(searchQuery);
      setConversations(next);
      if (activeConvId === id) {
        setActiveConvId(null);
        setMessages([]);
      }
    } catch {}
  };

  const handleDeleteMemoryFromChat = async (memoryId: string) => {
    try {
      await api.removeMemory(memoryId);
      const { memories } = await api.fetchMemories();
      setMemoryCount(memories.filter((m) => m.active).length);
    } catch {}
  };

  const handleTogglePin = async (messageId: string) => {
    try {
      const res = await api.togglePin(messageId);
      setPinnedIds(res.ids || []);
    } catch {}
  };

  const handleExportChat = async () => {
    if (!messages.length) return;
    const title = activeConvId
      ? conversations.find((c) => c.id === activeConvId)?.title || 'indexity-chat'
      : 'indexity-chat';
    const md = messages
      .map((m) => `### ${m.role === 'user' ? 'Вы' : 'INDEXITY'}\n\n${m.content}`)
      .join('\n\n---\n\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 40) || 'chat'}.md`;
    a.click();
    URL.revokeObjectURL(url);
    setCopiedChat(true);
    setTimeout(() => setCopiedChat(false), 1800);
  };

  const executeSend = async ({
    text,
    attachImages = [],
    overrideMode = mode,
    overrideSimple = simpleExplain,
    overrideLang = codeLanguage,
    explainMessageId = null,
  }: {
    text: string;
    attachImages?: ImageAttachment[];
    overrideMode?: ModeId;
    overrideSimple?: boolean;
    overrideLang?: string;
    explainMessageId?: string | null;
  }) => {
    setErrorBanner(null);
    setIsLoading(true);
    setStageLabel(overrideMode === 'code' ? 'Анализирую код…' : 'Думаю…');

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      await api.streamChat(
        {
          conversationId: activeConvId,
          text,
          images: attachImages,
          mode: overrideMode,
          simpleExplain: overrideSimple,
          codeLanguage: overrideLang,
          explainMessageId,
        },
        {
          onInit: (data) => {
            setActiveConvId(data.conversation.id);
            setMessages((prev) => [...prev, data.userMessage]);
          },
          onStage: (data) => setStageLabel(data.label),
          onMemorySaved: () => setMemoryCount((c) => c + 1),
          onDone: (data) => {
            setMessages((prev) => [...prev, data.assistantMessage]);
            setConversations(data.conversations);
            setStageLabel(null);
          },
          onError: (data) => {
            setErrorBanner(data.error || 'Произошла ошибка.');
            setStageLabel(null);
          },
        },
        ctrl.signal
      );
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setErrorBanner(err?.message || 'Ошибка соединения.');
      }
    } finally {
      setIsLoading(false);
      setStageLabel(null);
      abortRef.current = null;
    }
  };

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed && images.length === 0) return;

    // Trigger image generation if toggled on or explicit drawing prompt (incl. common typos)
    const isImagePrompt =
      imageMode ||
      /^(?:нарисуй|сген[еи]рируй|создай|сделай).*(?:картинк|изображен|рисунок|арт|аватарк|фото)/i.test(trimmed);

    if (isImagePrompt && trimmed) {
      const cleanPrompt = trimmed
        .replace(/^(?:нарисуй|сген[еи]рируй|создай|сделай)\s+(?:мне\s+)?(?:какую[- ]?нибудь\s+|какой[- ]?нибудь\s+)?(?:картинку|изображение|рисунок|арт|аватарку|фото)[:\s]*/i, '')
        .trim();
      setInput('');
      setImageMode(false);
      setErrorBanner(null);
      setIsLoading(true);
      setStageLabel('Рисую изображение…');
      try {
        const res = await api.generateImage({
          prompt: cleanPrompt || trimmed,
          conversationId: activeConvId,
        });
        setActiveConvId(res.conversation.id);
        setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
        setConversations(res.conversations);
      } catch (err: any) {
        setErrorBanner(err?.message || 'Не удалось создать изображение.');
      } finally {
        setIsLoading(false);
        setStageLabel(null);
      }
      return;
    }

    const imgs = [...images];
    setInput('');
    setImages([]);
    executeSend({ text: trimmed, attachImages: imgs });
  };

  const handleExplainSimpleMessage = (messageId: string) => {
    if (isLoading) return;
    executeSend({
      text: '',
      overrideMode: mode,
      overrideSimple: true,
      explainMessageId: messageId,
    });
  };

  const isEmpty = messages.length === 0 && !isLoading;
  const activeTitle = activeConvId
    ? conversations.find((c) => c.id === activeConvId)?.title || ''
    : '';
  const currentSwatch = THEME_COLORS.find((t) => t.id === themeColor)?.swatch;

  return (
    <div
      className="flex h-screen w-full overflow-hidden text-[var(--text)]"
      style={{ background: 'var(--bg)' }}
    >
      {!sidebarCollapsed && (
        <Sidebar
          conversations={conversations}
          activeId={activeConvId}
          mode={mode}
          memoryCount={memoryCount}
          searchQuery={searchQuery}
          baseTheme={baseTheme}
          themeColor={themeColor}
          isOpen={sidebarOpen}
          onCloseMobile={() => setSidebarOpen(false)}
          onCollapseDesktop={() => setSidebarCollapsed(true)}
          onSearchChange={setSearchQuery}
          onNewChat={handleNewChat}
          onSelectChat={handleSelectChat}
          onRenameChat={handleRenameChat}
          onDeleteChat={handleDeleteChat}
          onToggleWorkspaceMode={(m) => setMode(m === 'code' ? 'code' : mode === 'code' ? 'fast' : mode)}
          onOpenLibrary={() => setLibraryOpen(true)}
          onOpenMemory={() => setMemoryOpen(true)}
          onChangeBaseTheme={setBaseTheme}
          onChangeThemeColor={setThemeColor}
        />
      )}

      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Ultra-thin calm rainbow accent rule only when rainbow theme is active */}
        {themeColor === 'rainbow' && <div className="rainbow-hairline shrink-0" />}

        {/* Minimal quiet top bar */}
        <header className="flex h-12 shrink-0 items-center justify-between px-3 md:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] md:hidden cursor-pointer"
              title="Меню"
            >
              <Menu className="h-4 w-4" />
            </button>

            {sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                className="hidden rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] md:inline-flex cursor-pointer"
                title="Открыть панель"
              >
                <PanelLeft className="h-4 w-4" />
              </button>
            )}

            {activeTitle && (
              <span className="truncate text-[13.5px] font-medium text-[var(--text-secondary)]">
                {activeTitle}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleExportChat}
                className="rounded-md p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
                title={copiedChat ? 'Скопировано' : 'Скопировать диалог'}
              >
                <Share2 className="h-4 w-4" />
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setHeaderThemeOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
                title="Цвет и тема"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: currentSwatch }}
                />
                <Palette className="h-3.5 w-3.5" />
              </button>
              {headerThemeOpen && (
                <ThemePopover
                  position="bottom"
                  baseTheme={baseTheme}
                  color={themeColor}
                  onChangeBase={setBaseTheme}
                  onChangeColor={setThemeColor}
                  onClose={() => setHeaderThemeOpen(false)}
                />
              )}
            </div>
          </div>
        </header>

        {isEmpty ? (
          /* Quiet, warm, alive editorial welcome — like a real human-crafted desktop app */
          <main className="flex flex-1 flex-col items-center justify-center pb-20">
            <div className="mb-6 flex items-center gap-3">
              <IndexityMark size={34} color={themeColor} />
              <h1 className="font-editorial text-[34px] font-normal tracking-tight text-[var(--text)] sm:text-[38px]">
                {mode === 'code' ? 'Поработаем с кодом' : 'Помозгуем'}
              </h1>
            </div>

            <Composer
              mode={mode}
              codeLanguage={codeLanguage}
              simpleExplain={simpleExplain}
              imageMode={imageMode}
              isLoading={isLoading}
              value={input}
              images={images}
              onChangeValue={setInput}
              onChangeMode={setMode}
              onChangeCodeLanguage={setCodeLanguage}
              onToggleSimpleExplain={() => setSimpleExplain((s) => !s)}
              onToggleImageMode={() => setImageMode((v) => !v)}
              onAddImages={(imgs) => setImages((prev) => [...prev, ...imgs].slice(0, 4))}
              onRemoveImage={(idx) => setImages((prev) => prev.filter((_, i) => i !== idx))}
              onSend={handleSend}
              onStop={() => abortRef.current?.abort()}
            />
          </main>
        ) : (
          <>
            <main
              ref={scrollAreaRef}
              onScroll={handleScroll}
              className="flex-1 overflow-y-auto"
            >
              <div className="mx-auto w-full max-w-[700px] space-y-7 px-4 py-6">
                {messages.map((m) => (
                  <MessageItem
                    key={m.id}
                    message={m}
                    themeColor={themeColor}
                    isBusy={isLoading}
                    isPinned={pinnedIds.includes(m.id)}
                    onExplainSimple={handleExplainSimpleMessage}
                    onTogglePin={handleTogglePin}
                    onDeleteMemory={handleDeleteMemoryFromChat}
                  />
                ))}

                {isLoading && (
                  <div className="flex items-center gap-3 text-sm text-[var(--text-muted)] animate-fade-in">
                    <IndexityMark size={20} color={themeColor} />
                    <span className="flex items-center gap-1.5">
                      <span className="flex items-center gap-0.5">
                        <span className="dot-1 h-1 w-1 rounded-full bg-[var(--text-muted)]" />
                        <span className="dot-2 h-1 w-1 rounded-full bg-[var(--text-muted)]" />
                        <span className="dot-3 h-1 w-1 rounded-full bg-[var(--text-muted)]" />
                      </span>
                      <span>{stageLabel || 'Думаю…'}</span>
                    </span>
                  </div>
                )}

                <div ref={bottomRef} />
              </div>
            </main>

            {showScrollDown && (
              <button
                type="button"
                onClick={() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="absolute bottom-[106px] left-1/2 z-20 flex h-8 w-8 -translate-x-1/2 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--card-bg)] text-[var(--text)] shadow-sm transition hover:bg-[var(--surface-hover)] cursor-pointer"
                title="Вниз"
              >
                <ArrowDown className="h-4 w-4" />
              </button>
            )}

            {errorBanner && (
              <div className="mx-auto mb-1.5 w-full max-w-[700px] px-4">
                <div className="flex items-center justify-between rounded-lg bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
                  <span>{errorBanner}</span>
                  <button
                    type="button"
                    onClick={() => setErrorBanner(null)}
                    className="hover:underline cursor-pointer"
                  >
                    Скрыть
                  </button>
                </div>
              </div>
            )}

            <div className="pb-4 pt-1">
              <Composer
                mode={mode}
                codeLanguage={codeLanguage}
                simpleExplain={simpleExplain}
                imageMode={imageMode}
                isLoading={isLoading}
                value={input}
                images={images}
                onChangeValue={setInput}
                onChangeMode={setMode}
                onChangeCodeLanguage={setCodeLanguage}
                onToggleSimpleExplain={() => setSimpleExplain((s) => !s)}
                onToggleImageMode={() => setImageMode((v) => !v)}
                onAddImages={(imgs) => setImages((prev) => [...prev, ...imgs].slice(0, 4))}
                onRemoveImage={(idx) => setImages((prev) => prev.filter((_, i) => i !== idx))}
                onSend={handleSend}
                onStop={() => abortRef.current?.abort()}
              />
            </div>
          </>
        )}
      </div>

      <MemoryModal
        open={memoryOpen}
        onClose={() => setMemoryOpen(false)}
        onMemoriesChange={setMemoryCount}
      />
      <LibraryModal
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        onOpenConversation={handleSelectChat}
        onUnpin={(id) => setPinnedIds((prev) => prev.filter((x) => x !== id))}
      />
    </div>
  );
}
