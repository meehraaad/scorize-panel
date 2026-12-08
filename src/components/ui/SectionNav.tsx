import { useEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router';
import { tabClass } from './buttonStyles';
import { Icon, type IconName } from './Icon';

export interface Section {
  id: string;
  to: string;
  label: string;
  /** Match only this exact path (false keeps the tab active on its sub-pages). */
  end?: boolean;
  /** A number beside the label (already formatted for the locale), e.g. what waits there. */
  count?: string | undefined;
  /** An icon before the label (wide screens only; `segmented` look). */
  icon?: IconName;
}

/**
 * How the row looks: `pills` (an area's main tabs), `segmented` (a second level: parts on one
 * track), `track` (a phone's whole-width segmented row, its parts sharing the width) or `underline`
 * (a third level under those two: plain labels on a hairline).
 */
export type SectionNavLook = 'pills' | 'segmented' | 'track' | 'underline';

const LOOKS: Record<SectionNavLook, { list: string; item: (active: boolean) => string }> = {
  pills: {
    list: 'relative -mx-4 flex [scrollbar-width:none] gap-1.5 overflow-x-auto px-4 py-0.5 lg:mx-0 lg:px-0.5',
    item: tabClass,
  },
  segmented: {
    list: 'flex max-w-full [scrollbar-width:none] gap-1 self-start overflow-x-auto rounded-[14px] bg-track p-1',
    item: (active) =>
      `inline-flex min-h-11 flex-none items-center gap-2 rounded-[10px] px-3 text-sm font-semibold whitespace-nowrap ${
        active ? 'bg-surface text-text shadow-panel' : 'text-text-2 hover:text-text'
      }`,
  },
  track: {
    list: 'flex w-full [scrollbar-width:none] gap-0.5 overflow-x-auto rounded-[12px] bg-track p-[3px]',
    item: (active) =>
      `inline-flex min-h-11 flex-auto items-center justify-center gap-1.5 rounded-[9px] px-3 text-[13px] whitespace-nowrap ${
        active ? 'bg-surface font-semibold text-text shadow-panel' : 'text-text-2 hover:text-text'
      }`,
  },
  underline: {
    // Phones scroll the labels at their own width; wider screens share the whole row between them.
    list: 'flex [scrollbar-width:none] gap-5 overflow-x-auto shadow-[inset_0_-1px_0_var(--hair)] sm:gap-2',
    item: (active) =>
      `inline-flex h-11 flex-none items-center justify-center gap-2 text-sm font-semibold whitespace-nowrap sm:flex-1 ${
        active ? 'text-text shadow-[inset_0_-2px_0_var(--primary)]' : 'text-text-2 hover:text-text'
      }`,
  },
};

/** A row of tabs that scrolls sideways on narrow screens. */
export function SectionNav({
  label,
  sections,
  look = 'pills',
}: {
  label: string;
  sections: readonly Section[];
  look?: SectionNavLook;
}) {
  const style = LOOKS[look];
  const ref = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  // On a phone the current tab can sit past the row's edge: bring it in (sideways only).
  useEffect(() => {
    const nav = ref.current;
    const tab = nav?.querySelector('[aria-current="page"]');
    if (!nav || !tab) return;
    const row = nav.getBoundingClientRect();
    const box = tab.getBoundingClientRect();
    if (box.left < row.left) nav.scrollLeft -= row.left - box.left + 16;
    else if (box.right > row.right) nav.scrollLeft += box.right - row.right + 16;
  }, [pathname]);
  return (
    <nav ref={ref} aria-label={label} className={style.list}>
      {sections.map((section) => (
        <NavLink
          key={section.id}
          to={section.to}
          end={section.end ?? true}
          className={({ isActive }) => style.item(isActive)}
        >
          {section.icon && (
            <span className="max-sm:hidden">
              <Icon name={section.icon} size={16} />
            </span>
          )}
          {section.label}
          {section.count !== undefined && (
            <span className="text-[13px] font-normal text-text-2">{section.count}</span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
