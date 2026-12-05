import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { Icon } from '@/components/ui/Icon';

/**
 * A pill in a sentence (on the hero surface: a funnel's title is its filter) and its popover, which
 * closes on a pick (any option), Escape or a tap outside. Arrow keys move between its options.
 */
export function ChoicePopover({
  label,
  text,
  wide = false,
  children,
}: {
  /** What the pill picks; with its current text, the button's name. */
  label: string;
  text: string;
  /** A wider popover, for a long list with a search. */
  wide?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = (focus = true) => {
    setOpen(false);
    if (focus) button.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    // The picked option (or the search field) takes the keyboard.
    const first =
      panel.current?.querySelector<HTMLElement>('input, [aria-selected="true"]') ??
      panel.current?.querySelector<HTMLElement>('[role="option"]');
    first?.focus();
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const keys = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const options = [...(panel.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    const at = options.findIndex((option) => option === document.activeElement);
    const next =
      options[
        event.key === 'ArrowDown' ? Math.min(at + 1, options.length - 1) : Math.max(at - 1, 0)
      ];
    if (next) {
      event.preventDefault();
      next.focus();
    }
  };

  return (
    <span className="relative inline-flex">
      <button
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`${label}: ${text}`}
        onClick={() => setOpen((value) => !value)}
        className={`mx-0.5 inline-flex min-h-11 items-center gap-1.5 rounded-2xl border-b-2 border-funnel-accent px-2 pt-0.5 pb-1 leading-normal font-bold text-on-hero transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-hero sm:px-3 sm:pb-1.5 ${
          open ? 'bg-hero-line' : 'bg-hero-raised hover:bg-hero-line'
        }`}
      >
        {text}
        <Icon name="chevronDown" size={18} />
      </button>
      {open && (
        <div
          ref={panel}
          id={id}
          onKeyDown={keys}
          onClick={(event) => {
            if ((event.target as HTMLElement).closest('[role="option"]')) close();
          }}
          className={`absolute start-0 top-[calc(100%+10px)] z-20 flex max-w-[85vw] flex-col gap-0.5 rounded-card-sm bg-surface p-2 font-sans text-[15px] leading-normal font-medium text-text shadow-float ${
            wide ? 'w-[320px] gap-1 p-2.5 sm:w-[380px]' : 'w-[280px] sm:w-[300px]'
          }`}
        >
          {children}
        </div>
      )}
    </span>
  );
}

const optionClass = (selected: boolean, className: string) =>
  `${className} flex min-h-12 w-full items-center justify-between gap-3 rounded-xl py-1.5 ps-3.5 pe-3 text-start transition-colors focus-visible:outline-2 focus-visible:outline-focus ${
    selected ? 'bg-tint font-semibold' : 'hover:bg-canvas'
  }`;

/** One option of a popover's listbox; picking any option closes the popover. */
export function ChoiceOption({
  selected,
  onPick,
  className = '',
  children,
}: {
  selected: boolean;
  onPick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      onClick={onPick}
      className={optionClass(selected, className)}
    >
      {children}
    </button>
  );
}

/** A listbox of a few named options, each with a one-line hint; the picked one is ticked. */
export function ChoiceOptions<T extends string>({
  label,
  options,
  value,
  name,
  hint,
  onPick,
}: {
  label: string;
  options: readonly T[];
  value: T;
  name: (option: T) => string;
  hint: (option: T) => string;
  onPick: (value: T) => void;
}) {
  return (
    <div role="listbox" aria-label={label} className="flex flex-col gap-0.5">
      {options.map((option) => (
        <ChoiceOption key={option} selected={value === option} onPick={() => onPick(option)}>
          <span className="flex flex-col gap-0.5">
            <b className="font-semibold">{name(option)}</b>
            <span className="text-label font-normal text-text-2">{hint(option)}</span>
          </span>
          {value === option && <Icon name="check" size={18} />}
        </ChoiceOption>
      ))}
    </div>
  );
}
