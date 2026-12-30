import { useRef, useState } from 'react';
import { ArrowUp, Check, ChevronDown, Image as ImageIcon, Mic, MicOff, Plus, Square, X } from 'lucide-react';
import type { ImageAttachment, ModeId } from '../types';

interface ComposerProps {
  mode: ModeId;
  codeLanguage: string;
  simpleExplain: boolean;
  imageMode: boolean;
  isLoading: boolean;
  value: string;
  images: ImageAttachment[];
  onChangeValue: (v: string) => void;
  onChangeMode: (m: ModeId) => void;
  onChangeCodeLanguage: (lang: string) => void;
  onToggleSimpleExplain: () => void;
  onToggleImageMode: () => void;
  onAddImages: (imgs: ImageAttachment[]) => void;
  onRemoveImage: (index: number) => void;
  onSend: () => void;
  onStop: () => void;
}

const MODES: Array<{ id: ModeId; label: string; desc: string }> = [
  { id: 'fast', label: 'Быстрый', desc: 'Краткий ответ' },
  { id: 'smart', label: 'Умный', desc: 'Читает полные статьи' },
  { id: 'super', label: 'Суперумный', desc: 'Всё из статей и проверка' },
  { id: 'code', label: 'Индексити-Код', desc: 'Любой язык программирования' },
];

const CODE_LANGS = [
  { id: 'auto', label: 'Авто' },
  { id: 'Lua / Luau', label: 'Lua / Luau' },
  { id: 'C++', label: 'C++' },
  { id: 'Python', label: 'Python' },
  { id: 'JavaScript', label: 'JavaScript' },
  { id: 'TypeScript', label: 'TypeScript' },
  { id: 'C#', label: 'C#' },
  { id: 'Rust', label: 'Rust' },
  { id: 'Go', label: 'Go' },
  { id: 'Java', label: 'Java' },
  { id: 'SQL', label: 'SQL' },
  { id: 'HTML/CSS', label: 'HTML / CSS' },
  { id: 'Bash / PowerShell', label: 'Bash / PS' },
];

export function Composer({
  mode,
  codeLanguage,
  simpleExplain,
  imageMode,
  isLoading,
  value,
  images,
  onChangeValue,
  onChangeMode,
  onChangeCodeLanguage,
  onToggleSimpleExplain,
  onToggleImageMode,
  onAddImages,
  onRemoveImage,
  onSend,
  onStop,
}: ComposerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<any>(null);
  const [dragging, setDragging] = useState(false);
  const [modeOpen, setModeOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [listening, setListening] = useState(false);

  const toggleVoiceInput = () => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      alert('Голосовой ввод не поддерживается в этом браузере. Попробуйте Chrome или Edge.');
      return;
    }
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = 'ru-RU';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          onChangeValue(value ? `${value.trim()} ${transcript}` : transcript);
        }
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  const readFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (!list.length) return;
    const results: ImageAttachment[] = [];
    for (const file of list.slice(0, 4 - images.length)) {
      if (file.size > 6 * 1024 * 1024) continue;
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      results.push({ name: file.name || 'image.png', dataUrl });
    }
    if (results.length) onAddImages(results);
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onChangeValue(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 175)}px`;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isLoading && (value.trim() || images.length > 0)) {
        onSend();
        if (textareaRef.current) textareaRef.current.style.height = 'auto';
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files = e.clipboardData?.files;
    if (files && files.length > 0 && Array.from(files).some((f) => f.type.startsWith('image/'))) {
      e.preventDefault();
      readFiles(files);
    }
  };

  const canSend = !isLoading && (value.trim().length > 0 || images.length > 0);
  const currentMode = MODES.find((m) => m.id === mode) || MODES[0];
  const currentLang = CODE_LANGS.find((l) => l.id === codeLanguage) || CODE_LANGS[0];

  return (
    <div className="mx-auto w-full max-w-[700px] px-4">
      {/* Clean, flat white rounded-2xl composer box (like Claude desktop) */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files?.length) readFiles(e.dataTransfer.files);
        }}
        className={`rounded-2xl border bg-[var(--composer-bg)] px-3.5 pb-2.5 pt-3 shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition ${
          dragging
            ? 'border-[var(--accent)]'
            : 'border-[var(--composer-border)] focus-within:border-[var(--border-strong)]'
        }`}
      >
        {images.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {images.map((img, i) => (
              <div
                key={`${img.name}-${i}`}
                className="relative h-14 w-14 overflow-hidden rounded-xl border border-[var(--border)]"
              >
                <img src={img.dataUrl} alt={img.name} className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => onRemoveImage(i)}
                  className="absolute right-1 top-1 rounded-full bg-black/70 p-0.5 text-white cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={handleTextareaChange}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={
            imageMode
              ? 'Опишите картинку, которую нужно сгенерировать…'
              : mode === 'code'
              ? 'Опишите задачу или вставьте код…'
              : simpleExplain
              ? 'Напишите вопрос — объясню на пальцах…'
              : 'Чем могу помочь?'
          }
          className="max-h-[175px] min-h-[30px] w-full resize-none bg-transparent text-[15px] leading-relaxed text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
        />

        <div className="mt-2.5 flex items-center justify-between">
          <div className="flex items-center gap-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) readFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={images.length >= 4}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text)] disabled:opacity-40 cursor-pointer"
              title="Прикрепить изображение"
            >
              <Plus className="h-[18px] w-[18px] stroke-[1.75]" />
            </button>
          </div>

          <div className="flex items-center gap-1">
            {isLoading ? (
              <button
                type="button"
                onClick={onStop}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg transition hover:opacity-85 cursor-pointer"
                style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
                title="Остановить"
              >
                <Square className="h-3 w-3 fill-current" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition cursor-pointer ${
                    listening
                      ? 'bg-[var(--danger-soft)] text-[var(--danger)] animate-pulse'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]'
                  }`}
                  title={listening ? 'Остановить запись' : 'Голосовой ввод'}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (canSend) {
                      onSend();
                      if (textareaRef.current) textareaRef.current.style.height = 'auto';
                    }
                  }}
                  disabled={!canSend}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-25 cursor-pointer"
                  style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
                  title="Отправить"
                >
                  <ArrowUp className="h-4 w-4 stroke-[2.2]" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Quiet borderless text-only bar UNDER the composer (like Claude desktop!) */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[12.5px] text-[var(--text-secondary)]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleSimpleExplain}
            className={`inline-flex items-center gap-1.5 transition cursor-pointer ${
              simpleExplain
                ? 'font-medium text-[var(--simple-text)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text)]'
            }`}
            title="Объяснить простыми словами с жизненной аналогией"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                simpleExplain ? 'bg-[var(--simple-text)]' : 'bg-[var(--text-muted)]/50'
              }`}
            />
            <span>Объяснить на пальцах</span>
          </button>

          <button
            type="button"
            onClick={onToggleImageMode}
            className={`inline-flex items-center gap-1 transition cursor-pointer ${
              imageMode
                ? 'font-medium text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text)]'
            }`}
            title="Сгенерировать картинку по описанию"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>Картинка</span>
          </button>

          {mode === 'code' && !imageMode && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setLangOpen((v) => !v);
                  setModeOpen(false);
                }}
                className="inline-flex items-center gap-1 text-[var(--text-secondary)] transition hover:text-[var(--text)] cursor-pointer"
              >
                <span>Язык: {currentLang.label}</span>
                <ChevronDown className="h-3 w-3 opacity-70" />
              </button>
              {langOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setLangOpen(false)} />
                  <div className="absolute bottom-7 left-0 z-50 max-h-64 w-40 overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--card-bg)] p-1 shadow-lg">
                    {CODE_LANGS.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => {
                          onChangeCodeLanguage(l.id);
                          setLangOpen(false);
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--surface-hover)] cursor-pointer"
                      >
                        <span>{l.label}</span>
                        {codeLanguage === l.id && <Check className="h-3 w-3 text-[var(--accent-text)]" />}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <div className="relative flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setModeOpen((v) => !v);
              setLangOpen(false);
            }}
            className="inline-flex items-center gap-1 transition hover:text-[var(--text)] cursor-pointer"
          >
            <span className="font-medium text-[var(--text)]">{currentMode.label}</span>
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>

          {modeOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setModeOpen(false)} />
              <div className="absolute bottom-7 right-0 z-50 w-56 rounded-xl border border-[var(--border-strong)] bg-[var(--card-bg)] p-1 shadow-lg">
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onChangeMode(m.id);
                      setModeOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition hover:bg-[var(--surface-hover)] cursor-pointer ${
                      mode === m.id ? 'bg-[var(--surface)]' : ''
                    }`}
                  >
                    <div>
                      <div className="font-medium text-[var(--text)]">{m.label}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">{m.desc}</div>
                    </div>
                    {mode === m.id && <Check className="h-3.5 w-3.5 text-[var(--accent-text)]" />}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
