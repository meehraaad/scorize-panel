import { buttonClass, tabClass } from './buttonStyles';
import { Icon } from './Icon';

/** A row of pill buttons to filter a list, each with its count. Scrolls sideways on phones. */
export function FilterTabs<T extends string>({
  label,
  options,
  value,
  onChange,
  look = 'tabs',
  compact = false,
}: {
  label: string;
  /** `count` already formatted for the locale. */
  options: readonly { value: T; label: string; count?: string }[];
  value: T;
  onChange: (value: T) => void;
  /** `segmented`: one grey track, the chosen tab raised in it (a page's own places). */
  look?: 'tabs' | 'pills' | 'segmented';
  /** Smaller tabs for a narrow column. */
  compact?: boolean;
}) {
  if (look === 'segmented')
    return (
      <div className="-mx-4 flex [scrollbar-width:none] overflow-x-auto px-4 lg:mx-0 lg:justify-center lg:px-0">
        <div
          role="group"
          aria-label={label}
          className="flex flex-none gap-1 rounded-[14px] bg-track p-1"
        >
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={value === option.value}
              onClick={() => onChange(option.value)}
              className={`inline-flex min-h-11 flex-none items-center gap-2 rounded-[10px] px-4 text-sm font-semibold whitespace-nowrap ${
                value === option.value
                  ? 'bg-surface text-text shadow-panel'
                  : 'text-text-2 hover:text-text'
              }`}
            >
              {option.label}
              {option.count !== undefined && (
                <span className="text-[13px] font-normal text-text-2">{option.count}</span>
              )}
            </button>
          ))}
        </div>
      </div>
    );
  return (
    <div
      role="group"
      aria-label={label}
      className="relative -mx-4 flex [scrollbar-width:none] gap-1.5 overflow-x-auto px-4 py-0.5 lg:mx-0 lg:px-0.5"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={
            look === 'pills'
              ? buttonClass(value === option.value ? 'dark' : 'outline')
              : tabClass(value === option.value, compact)
          }
        >
          {option.label}
          {option.count !== undefined && (
            <span
              className={`text-[13px] font-normal ${look === 'pills' && value === option.value ? 'text-on-hero-2' : 'text-text-2'}`}
            >
              {option.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/** Search box with its icon; the label is for screen readers (the placeholder shows the hint). */
export function SearchField({
  label,
  placeholder,
  value,
  onChange,
  className = 'flex-[1_1_100%] sm:flex-[0_1_300px]',
  maxLength,
  onEnter,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  maxLength?: number;
  /** Enter in the field (e.g. create what was typed). */
  onEnter?: () => void;
}) {
  return (
    <label
      className={`flex h-11 items-center gap-2 rounded-full bg-surface px-4 text-text-2 shadow-[inset_0_0_0_1px_var(--line-2)] focus-within:shadow-[inset_0_0_0_2px_var(--focus)] ${className}`}
    >
      <Icon name="search" size={18} />
      <span className="sr-only">{label}</span>
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={
          onEnter &&
          ((event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
            event.preventDefault();
            onEnter();
          })
        }
        maxLength={maxLength}
        placeholder={placeholder}
        className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-text outline-0 placeholder:text-text-2"
      />
    </label>
  );
}
