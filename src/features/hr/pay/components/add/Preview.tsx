import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { useFormat } from '@/lib/i18n/useFormat';
import { conflictOf, groupsOf } from './usePreviewed';

export type Tone = 'plus' | 'minus' | 'plain';

export interface EffectRow {
  id: number;
  name: string;
  role: string | null;
  effect: string;
  tone: Tone;
  /** A line under the effect (a change already set for later). */
  warning?: string | null;
}

const TONE: Record<Tone, string> = {
  plus: 'text-good',
  minus: 'text-danger',
  plain: 'text-text-2',
};

/** The form beside its preview on a wide screen, one under the other on a phone. */
export function Columns({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <div className="flex min-w-0 flex-col gap-6">{main}</div>
      <div className="flex min-w-0 flex-col gap-3 self-start lg:sticky lg:top-0">{side}</div>
    </div>
  );
}

/** A numbered step of the form («۳. چقدر و کی»). */
export function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h3 className="m-0 text-[15px] font-bold">{title}</h3>
      {children}
    </section>
  );
}

/** A 409 or another failure, in words; the form keeps what was typed. */
export function SaveError({
  error,
  groupName,
}: {
  error: unknown;
  groupName?: (label: string) => string;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  if (!error) return null;
  const code = conflictOf(error);
  const groups = groupsOf(error);
  return (
    <Notice tone="error">
      {code
        ? t(`pay.add.errors.${code}`, {
            groups: f.list(groups.map((label) => groupName?.(label) ?? label)),
          })
        : t('error')}
    </Notice>
  );
}

/**
 * «پیش‌نمایش»: the sentence of what is added, how many it reaches, what it costs and each person's
 * effect, as Django works it out; then save and the note that final months don't change.
 */
export function Preview({
  sentence,
  count,
  costLabel,
  cost,
  rows,
  loading,
  empty,
  note,
  problem,
  saveLabel,
  canSave,
  saving,
  onSave,
}: {
  sentence: string;
  count: number;
  costLabel: string;
  cost: string;
  rows: EffectRow[];
  loading: boolean;
  /** Shown instead of the list (nothing picked yet). */
  empty: string | null;
  /** Under the figures: what the numbers are based on. */
  note?: string | null;
  /** A preview's 409 or a save's failure. */
  problem?: ReactNode;
  saveLabel: string;
  canSave: boolean;
  saving: boolean;
  onSave: () => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  return (
    <>
      <section
        aria-label={t('pay.add.preview')}
        aria-live="polite"
        className="flex flex-col gap-4 rounded-2xl bg-money-hero p-5 text-on-hero"
      >
        <h3 className="m-0 text-[13px] font-semibold text-on-hero-2">{t('pay.add.preview')}</h3>
        <p className="m-0 text-[15px] leading-7 font-semibold">{sentence}</p>
        <dl className="m-0 grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <dt className="text-[13px] text-on-hero-2">{t('pay.add.count')}</dt>
            <dd className="m-0 text-lead font-bold">
              {t('pay.add.people', { n: f.number(count) })}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-[13px] text-on-hero-2">{costLabel}</dt>
            <dd className="m-0 text-lead font-bold">
              <bdi>{cost}</bdi>
            </dd>
          </div>
        </dl>
        {note && <p className="m-0 text-[13px] leading-6 text-on-hero-2">{note}</p>}
      </section>
      {empty ? (
        <p className="m-0 text-[14px] text-text-2">{empty}</p>
      ) : loading && rows.length === 0 ? (
        <SkeletonRows rows={3} />
      ) : (
        <ul className="m-0 flex max-h-80 list-none flex-col gap-2 overflow-y-auto p-0">
          {rows.map((row) => (
            <li key={row.id} className="flex items-center gap-3 rounded-xl bg-tint px-3 py-2">
              <span
                aria-hidden="true"
                className="grid size-8 flex-none place-items-center rounded-full bg-surface text-[13px] font-bold text-primary-text"
              >
                {row.name.slice(0, 1)}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[14px] font-semibold">{row.name}</span>
                {row.role && <span className="truncate text-[12px] text-text-2">{row.role}</span>}
              </span>
              <span className="flex flex-col items-end">
                <bdi className={`text-[14px] font-semibold tabular-nums ${TONE[row.tone]}`}>
                  {row.effect}
                </bdi>
                {row.warning && <span className="text-[12px] text-warn">{row.warning}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {problem}
      <Button disabled={!canSave || saving} onClick={onSave}>
        {saveLabel}
      </Button>
      <p className="m-0 text-[13px] leading-6 text-text-2">{t('pay.add.finalNote')}</p>
    </>
  );
}
