import { Check, Moon, Sun } from 'lucide-react';
import type { BaseTheme, ThemeColor } from '../types';

interface ThemePopoverProps {
  baseTheme: BaseTheme;
  color: ThemeColor;
  onChangeBase: (b: BaseTheme) => void;
  onChangeColor: (c: ThemeColor) => void;
  onClose: () => void;
  position?: 'top' | 'bottom';
}

export const THEME_COLORS: Array<{
  id: ThemeColor;
  label: string;
  swatch: string;
}> = [
  { id: 'red', label: 'Красная', swatch: '#b83a3a' },
  { id: 'orange', label: 'Оранжевая', swatch: '#c96442' },
  { id: 'yellow', label: 'Жёлтая', swatch: '#a67c1e' },
  { id: 'green', label: 'Зелёная', swatch: '#2d6a4f' },
  { id: 'cyan', label: 'Голубая', swatch: '#256f8a' },
  { id: 'blue', label: 'Синяя', swatch: '#2b4c7e' },
  { id: 'violet', label: 'Фиолетовая', swatch: '#5b4686' },
  {
    id: 'rainbow',
    label: 'Радужная',
    swatch: 'conic-gradient(#b83a3a, #c96442, #a67c1e, #2d6a4f, #256f8a, #2b4c7e, #5b4686, #b83a3a)',
  },
  { id: 'neutral', label: 'Графит', swatch: '#45433e' },
];

export function ThemePopover({
  baseTheme,
  color,
  onChangeBase,
  onChangeColor,
  onClose,
  position = 'bottom',
}: ThemePopoverProps) {
  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div
        className={`absolute z-50 w-[252px] rounded-xl border border-[var(--border-strong)] bg-[var(--card-bg)] p-3 shadow-lg animate-fade-in ${
          position === 'top' ? 'bottom-11 right-0' : 'right-0 top-10'
        }`}
        role="dialog"
        aria-label="Оформление"
      >
        <div className="mb-1.5 text-[11px] font-medium text-[var(--text-muted)]">Тема</div>
        <div className="mb-3 grid grid-cols-2 gap-1 rounded-lg bg-[var(--surface)] p-0.5">
          <button
            type="button"
            onClick={() => onChangeBase('light')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition cursor-pointer ${
              baseTheme === 'light'
                ? 'bg-[var(--card-bg)] text-[var(--text)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text)]'
            }`}
          >
            <Sun className="h-3.5 w-3.5" />
            <span>Светлая</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeBase('dark')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition cursor-pointer ${
              baseTheme === 'dark'
                ? 'bg-[var(--card-bg)] text-[var(--text)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text)]'
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            <span>Тёмная</span>
          </button>
        </div>

        <div className="mb-1.5 text-[11px] font-medium text-[var(--text-muted)]">Цвет</div>
        <div className="grid grid-cols-3 gap-1">
          {THEME_COLORS.map((tc) => {
            const active = color === tc.id;
            return (
              <button
                key={tc.id}
                type="button"
                onClick={() => onChangeColor(tc.id)}
                className={`flex flex-col items-center gap-1 rounded-lg px-1 py-1.5 text-[11px] transition cursor-pointer ${
                  active
                    ? 'bg-[var(--surface)] font-medium text-[var(--text)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface)]/70'
                }`}
              >
                <span
                  className="flex h-5 w-5 items-center justify-center rounded-full"
                  style={{ background: tc.swatch }}
                >
                  {active && <Check className="h-3 w-3 text-white drop-shadow" />}
                </span>
                <span className="truncate">{tc.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
