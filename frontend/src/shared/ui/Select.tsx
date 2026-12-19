import { Check, ChevronDown } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { field } from './styles';

type Indicator = 'green' | 'blue' | 'amber' | 'red' | 'gray';

export type SelectOption = {
  value: string;
  label: string;
  indicator?: Indicator;
  disabled?: boolean;
};

type Position = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
};

const indicatorClass: Record<Indicator, string> = {
  green: 'bg-emerald-500',
  blue: 'bg-blue-500',
  amber: 'bg-amber-500',
  red: 'bg-rose-500',
  gray: 'bg-slate-400',
};

export function Select({
  options,
  value,
  defaultValue,
  onValueChange,
  name,
  inputId,
  ariaLabel,
  disabled = false,
  className = '',
  searchable = false,
  searchPlaceholder = 'Search',
  noOptionsLabel = 'No options found',
}: {
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  name?: string;
  inputId?: string;
  ariaLabel: string;
  disabled?: boolean;
  className?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  noOptionsLabel?: string;
}) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [ownValue, setOwnValue] = useState(
    defaultValue ?? options[0]?.value ?? '',
  );
  const [open, setOpen] = useState(false);
  const [rendered, setRendered] = useState(false);
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState<Position | null>(null);
  const [search, setSearch] = useState('');
  const selectedValue = value ?? ownValue;
  const selectedIndex = options.findIndex(
    (option) => option.value === selectedValue,
  );
  const selected = options[selectedIndex];
  const visibleOptions = searchable
    ? options.filter((option) =>
        `${option.label} ${option.value}`
          .toLocaleLowerCase()
          .includes(search.trim().toLocaleLowerCase()),
      )
    : options;
  const dialogHost = triggerRef.current?.closest('dialog[open]');

  useEffect(() => {
    if (value === undefined)
      setOwnValue(defaultValue ?? options[0]?.value ?? '');
  }, [defaultValue, value, options[0]?.value]);

  useEffect(() => {
    const form = triggerRef.current?.closest('form');
    if (!form || value !== undefined) return;
    const reset = () => setOwnValue(defaultValue ?? options[0]?.value ?? '');
    form.addEventListener('reset', reset);
    return () => form.removeEventListener('reset', reset);
  }, [defaultValue, value, options[0]?.value]);

  useEffect(
    () => () => {
      if (exitTimer.current) clearTimeout(exitTimer.current);
    },
    [],
  );

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(Math.max(rect.width, 180), window.innerWidth - 16);
    const left = Math.min(
      Math.max(8, rect.left),
      window.innerWidth - width - 8,
    );
    const wantedHeight = options.length * 40 + (searchable ? 68 : 12);
    const below = window.innerHeight - rect.bottom - 8;
    const above = rect.top - 8;
    const placeAbove = below < wantedHeight && above > below;
    const maxHeight = Math.max(
      64,
      Math.min(wantedHeight, placeAbove ? above : below),
    );
    setPosition({
      left,
      width,
      maxHeight,
      top: placeAbove
        ? Math.max(8, rect.top - Math.min(wantedHeight, maxHeight) - 4)
        : rect.bottom + 4,
    });
  }, [options.length, searchable]);

  const close = useCallback(() => {
    setOpen(false);
    setSearch('');
    if (exitTimer.current) clearTimeout(exitTimer.current);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setRendered(false);
    } else {
      exitTimer.current = setTimeout(() => setRendered(false), 150);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    function outside(event: PointerEvent) {
      const target = event.target as Node;
      if (
        !triggerRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        close();
      }
    }
    document.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('pointerdown', outside);
    };
  }, [open, updatePosition, close]);

  useEffect(() => {
    if (open && searchable) searchRef.current?.focus();
  }, [open, searchable]);

  useEffect(() => {
    if (open) {
      menuRef.current
        ?.querySelector<HTMLElement>(`[data-option-index="${active}"]`)
        ?.scrollIntoView({ block: 'nearest' });
    }
  }, [active, open]);

  function show(
    nextActive = Math.max(
      0,
      visibleOptions.findIndex((option) => option.value === selectedValue),
    ),
  ) {
    if (disabled) return;
    if (exitTimer.current) clearTimeout(exitTimer.current);
    updatePosition();
    setActive(Math.max(0, nextActive));
    setSearch('');
    setRendered(true);
    setOpen(true);
  }

  function choose(index: number) {
    const option = visibleOptions[index];
    if (!option || option.disabled) return;
    if (value === undefined) setOwnValue(option.value);
    onValueChange?.(option.value);
    close();
    triggerRef.current?.focus();
  }

  function step(direction: number, from = active) {
    if (!visibleOptions.length) return from;
    let next = from;
    for (let count = 0; count < visibleOptions.length; count += 1) {
      next = (next + direction + visibleOptions.length) % visibleOptions.length;
      if (!visibleOptions[next].disabled) return next;
    }
    return from;
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      close();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      if (open) setActive(step(direction));
      else show(step(direction, selectedIndex < 0 ? -1 : selectedIndex));
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const index = event.key === 'Home' ? 0 : visibleOptions.length - 1;
      if (open) setActive(index);
      else show(index);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (open) choose(active);
      else show();
    }
  }

  return (
    <>
      {name && (
        <input
          type="hidden"
          name={name}
          value={selectedValue}
          disabled={disabled}
        />
      )}
      <button
        ref={triggerRef}
        id={inputId}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={rendered ? `${id}-listbox` : undefined}
        aria-activedescendant={open ? `${id}-option-${active}` : undefined}
        disabled={disabled}
        className={`${field} flex items-center justify-between gap-3 text-left disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKeyDown}
      >
        <span className="flex min-w-0 items-center gap-2 truncate">
          {selected?.indicator && (
            <span
              aria-hidden="true"
              className={`size-2 shrink-0 rounded-full ${indicatorClass[selected.indicator]}`}
            />
          )}
          <span className="truncate">{selected?.label || ariaLabel}</span>
        </span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`shrink-0 text-stone-500 transition-transform dark:text-slate-400 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {rendered &&
        position &&
        createPortal(
          <div
            ref={menuRef}
            role="presentation"
            aria-hidden={!open}
            data-state={open ? 'open' : 'closed'}
            className="select-popover z-[80] overflow-y-auto rounded-xl border border-stone-200 bg-white p-1 shadow-xl shadow-stone-900/10 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/30"
            style={{
              ...position,
              position: dialogHost ? 'absolute' : 'fixed',
              top:
                position.top - (dialogHost?.getBoundingClientRect().top ?? 0),
              left:
                position.left - (dialogHost?.getBoundingClientRect().left ?? 0),
            }}
          >
            {searchable && (
              <input
                ref={searchRef}
                type="search"
                value={search}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="mb-1 w-full rounded-lg border-0 bg-transparent px-3 py-2 text-sm outline-none placeholder:text-stone-400 focus-visible:ring-2 focus-visible:ring-emerald-600 dark:placeholder:text-slate-500"
                onChange={(event) => {
                  setSearch(event.target.value);
                  setActive(0);
                  updatePosition();
                }}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    setActive((current) =>
                      step(event.key === 'ArrowDown' ? 1 : -1, current),
                    );
                  } else if (event.key === 'Enter' && visibleOptions.length) {
                    event.preventDefault();
                    choose(active);
                  } else if (event.key === 'Escape') {
                    event.preventDefault();
                    close();
                    triggerRef.current?.focus();
                  } else if (event.key === 'Tab') {
                    close();
                  }
                }}
              />
            )}
            <div id={`${id}-listbox`} role="listbox" aria-label={ariaLabel}>
              {visibleOptions.length === 0 ? (
                <p className="px-3 py-2 text-sm text-stone-500 dark:text-slate-400">
                  {noOptionsLabel}
                </p>
              ) : (
                visibleOptions.map((option, index) => (
                  <div
                    key={option.value}
                    id={`${id}-option-${index}`}
                    data-option-index={index}
                    role="option"
                    tabIndex={-1}
                    aria-selected={option.value === selectedValue}
                    aria-disabled={option.disabled || undefined}
                    data-active={open && active === index ? 'true' : undefined}
                    className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-stone-800 outline-none transition-colors hover:bg-stone-100 data-[active=true]:bg-emerald-50 dark:text-slate-100 dark:hover:bg-slate-800 dark:data-[active=true]:bg-emerald-900/30 ${option.disabled ? 'cursor-not-allowed opacity-40' : ''}`}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => choose(index)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        choose(index);
                      }
                    }}
                  >
                    {option.indicator && (
                      <span
                        aria-hidden="true"
                        className={`size-2 shrink-0 rounded-full ${indicatorClass[option.indicator]}`}
                      />
                    )}
                    <span className="min-w-0 flex-1 truncate">
                      {option.label}
                    </span>
                    {option.value === selectedValue && (
                      <Check
                        size={16}
                        aria-hidden="true"
                        className="shrink-0 text-emerald-700 dark:text-emerald-400"
                      />
                    )}
                  </div>
                ))
              )}
            </div>
          </div>,
          dialogHost ?? document.body,
        )}
    </>
  );
}
