import React, { useState, useRef, useEffect } from 'react';
import { Check, ChevronDown, X, XCircle } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export interface LogoSelectOption<T extends string = string> {
  id: T;
  label: string;
  logo: string;
}

export interface QuickAction {
  label: string;
  active?: boolean;
  onClick: () => void;
}

interface MultiSelectLogoDropdownProps<T extends string = string> {
  options: LogoSelectOption<T>[];
  selected: Set<T>;
  onToggle: (id: T) => void;
  onClearAll?: () => void;
  quickActions?: QuickAction[];
  placeholder: string;
  clearLabel?: string;
  ariaLabel?: string;
  hideDone?: boolean;
}

export function MultiSelectLogoDropdown<T extends string = string>({
  options,
  selected,
  onToggle,
  onClearAll,
  quickActions,
  placeholder,
  clearLabel = 'Clear all',
  ariaLabel,
  hideDone = false
}: MultiSelectLogoDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const { t } = useLanguage();

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const selectedOptions = options.filter((o) => selected.has(o.id));

  return (
    <div ref={rootRef} className="relative">
      {/* Compact Multi-Select Trigger Box (Logo-only chips + × remove button) */}
      <div
        role="combobox"
        tabIndex={0}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setOpen((v) => !v);
          }
        }}
        className={`flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-1.5 rounded-xl border px-2 py-1.5 transition sm:min-h-[50px] sm:gap-2 sm:px-2.5 sm:py-2 ${
          open
            ? 'border-[#C89B3C] bg-white ring-2 ring-[#C89B3C]/20'
            : 'border-[#E5DFD2] bg-[#FAF8F4] hover:border-[#C89B3C]/70 hover:bg-white'
        }`}
      >
        <div className="no-scrollbar flex min-w-0 flex-1 flex-nowrap items-center gap-1 overflow-x-auto sm:gap-1.5">
          {selectedOptions.length === 0 ? (
            <span className="truncate px-1.5 text-sm font-medium text-gray-400">{placeholder}</span>
          ) : (
            selectedOptions.map((opt) => (
              <span
                key={opt.id}
                title={opt.label}
                className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-[#E5DFD2] bg-white py-0.5 pr-0.5 pl-1 shadow-2xs transition hover:border-[#C89B3C]/70 sm:gap-1 sm:py-1 sm:pr-1 sm:pl-1.5"
              >
                <img
                  src={opt.logo}
                  alt={opt.label}
                  loading="eager"
                  decoding="async"
                  className="h-[18px] w-[18px] shrink-0 rounded object-contain sm:h-6 sm:w-6"
                />
                <button
                  type="button"
                  aria-label={`Remove ${opt.label}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggle(opt.id);
                  }}
                  className="flex h-4 w-4 items-center justify-center rounded-md text-[#6B7280] transition hover:bg-[#F3EFE6] hover:text-[#111827] sm:h-5 sm:w-5"
                >
                  <X className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={2.5} />
                </button>
              </span>
            ))
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5 pl-0.5 sm:gap-1 sm:pl-1">
          {onClearAll && selectedOptions.length > 0 && (
            <button
              type="button"
              title={clearLabel}
              aria-label={clearLabel}
              onClick={(e) => {
                e.stopPropagation();
                onClearAll();
              }}
              className="flex h-6 w-6 items-center justify-center rounded-lg text-gray-400 transition hover:bg-[#F3EFE6] hover:text-[#111827] sm:h-7 sm:w-7"
            >
              <XCircle className="h-4 w-4" />
            </button>
          )}
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-lg text-gray-500 transition sm:h-7 sm:w-7 ${
              open ? 'bg-[#FBF5E6] text-[#9A7020]' : ''
            }`}
          >
            <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
          </span>
        </div>
      </div>

      {/* Dropdown List Panel */}
      {open && (
        <div
          role="listbox"
          aria-multiselectable="true"
          className="absolute right-0 left-0 z-40 mt-2 overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-2xl"
        >
          {quickActions && quickActions.length > 0 && (
            <div
              className={`flex items-center justify-between gap-2 border-b border-[#EFECE4] bg-[#FAF8F4] px-3 py-2 ${
                hideDone ? '' : 'flex-wrap'
              }`}
            >
              <div
                className={`flex items-center gap-1.5 ${
                  hideDone ? 'no-scrollbar w-full flex-nowrap overflow-x-auto' : 'flex-wrap'
                }`}
              >
                {quickActions.map((act) => (
                  <button
                    key={act.label}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      act.onClick();
                    }}
                    className={`btn-tactile shrink-0 rounded-full border px-2.5 py-1 text-xs font-bold whitespace-nowrap transition ${
                      act.active
                        ? 'border-[#C89B3C] bg-[#0F1218] text-[#F0CB75]'
                        : 'border-[#E5DFD2] bg-white text-[#4A3C22] hover:border-[#C89B3C] hover:bg-[#FBF5E6]'
                    }`}
                  >
                    {act.label}
                  </button>
                ))}
              </div>
              {!hideDone && (
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="shrink-0 rounded-lg border border-[#E5DFD2] bg-white px-2.5 py-1 text-xs font-bold text-[#9A7020] transition hover:border-[#C89B3C] hover:bg-[#FBF5E6]"
                >
                  {t('Done', '完成')}
                </button>
              )}
            </div>
          )}

          <div className="max-h-[340px] divide-y divide-[#F5F2EB] overflow-y-auto p-1.5">
            {options.map((opt) => {
              const isSelected = selected.has(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => onToggle(opt.id)}
                  className={`flex min-h-[50px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition ${
                    isSelected
                      ? 'bg-[#FBF5E6] text-[#111827]'
                      : 'text-[#374151] hover:bg-[#FAF8F4] hover:text-[#111827]'
                  }`}
                >
                  {/* Leftmost Checkmark Slot */}
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                    {isSelected && <Check className="h-4.5 w-4.5 text-[#C89B3C]" strokeWidth={3} />}
                  </span>

                  {/* Larger Crisp Official Logo */}
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E5DFD2] bg-white p-0.5 shadow-2xs">
                    <img
                      src={opt.logo}
                      alt={opt.label}
                      className="h-full w-full rounded object-contain"
                    />
                  </span>

                  {/* Larger Single-Line Operator / Source Name */}
                  <span
                    className={`min-w-0 flex-1 text-[16px] whitespace-nowrap ${
                      isSelected ? 'font-extrabold text-[#111827]' : 'font-semibold text-[#374151]'
                    }`}
                  >
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
