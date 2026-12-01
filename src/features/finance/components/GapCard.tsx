import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { useWide } from '@/components/ui/useWide';
import { useFormat } from '@/lib/i18n/useFormat';
import type { BalanceGap, FlowAccount } from '../api';
import { useFinanceFormat, type Sign } from '../format';

/** Wide enough for the chain beside its explanation; narrower, the chain folds under the facts. */
const SIDE_BY_SIDE = 720;

/**
 * An account whose bank balance doesn't add up (canvas board 6): for each open gap, the chain of
 * bank messages from the last balance that fitted to the one that doesn't, what the balance should
 * have been, and what the bank wrote. Amounts are tomans: only bank accounts send balances.
 */
export function GapCard({
  row,
  onExplain,
}: {
  row: FlowAccount;
  onExplain: (gap: BalanceGap) => void;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const card = useRef<HTMLElement>(null);
  const wide = useWide(card, SIDE_BY_SIDE);
  const open = row.gaps.filter((gap) => gap.state === 'open');
  const money = (amount: number) => m.money(amount, row.account.currency);
  const signed = (sign: Sign, amount: number) => m.signed(sign, amount, row.account.currency);
  const headingId = `gap-account-${String(row.account.id)}`;

  return (
    <Card ref={card} aria-labelledby={headingId} className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 lg:px-6 lg:py-5">
        <h3 id={headingId} className="m-0 flex-1 text-base font-bold">
          {m.account(row.account)}
        </h3>
        {row.bank && (
          <span className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
            <span>
              <span className="text-text-2">{t('flow.bankBalance')} </span>
              <span className="font-semibold tabular-nums">{money(row.bank.balance)}</span>
            </span>
            <span>
              <span className="text-text-2">{t('flow.ourBalance')} </span>
              <span className="font-semibold tabular-nums">{money(row.bank.ledger)}</span>
            </span>
          </span>
        )}
        <Chip tone="danger" small>
          {t('flow.openCount', { n: f.number(open.length) })}
        </Chip>
      </div>
      {open.map((gap) => (
        <GapBody
          key={gap.id}
          gap={gap}
          holder={row.holder?.name ?? null}
          wide={wide}
          money={money}
          signed={signed}
          onExplain={() => onExplain(gap)}
        />
      ))}
    </Card>
  );
}

function GapBody({
  gap,
  holder,
  wide,
  money,
  signed,
  onExplain,
}: {
  gap: BalanceGap;
  holder: string | null;
  wide: boolean;
  money: (amount: number) => string;
  signed: (sign: Sign, amount: number) => string;
  onExplain: () => void;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const short = gap.difference < 0;
  const span = { start: f.time(gap.before.at), end: f.time(gap.after.at) };
  const sameDay = f.dateShort(gap.before.at) === f.dateShort(gap.after.at);
  const headline = t(short ? 'flow.gap.short' : 'flow.gap.over', {
    ...(sameDay
      ? span
      : {
          start: t('flow.dayTime', { day: f.dateShort(gap.before.at), time: span.start }),
          end: t('flow.dayTime', { day: f.dateShort(gap.after.at), time: span.end }),
        }),
    amount: money(Math.abs(gap.difference)),
  });
  const explain = gap.may_explain && <Button onClick={onExplain}>{t('flow.gap.explain')}</Button>;

  return (
    <section
      aria-label={headline}
      className={`grid px-5 pt-2 pb-5 shadow-[inset_0_1px_0_var(--hair)] lg:px-6 ${
        wide ? 'grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-7' : 'gap-5'
      }`}
    >
      {wide ? (
        <Chain gap={gap} money={money} signed={signed} />
      ) : (
        <div className="flex flex-col gap-2 pt-3">
          <Fact label={t('flow.gap.expected')} value={money(gap.expected)} />
          <Fact label={t('flow.gap.bankSays')} value={money(gap.observed)} danger />
        </div>
      )}
      <div className={`flex flex-col gap-3 ${wide ? 'py-4' : ''}`}>
        <p className="m-0 font-bold">{headline}</p>
        <p className="m-0 text-sm leading-6 text-text-2">
          {t('flow.gap.late')}{' '}
          {holder ? t('flow.gap.holderKnows', { name: holder }) : t('flow.gap.financeKnows')}
        </p>
        {wide ? (
          <div className="flex flex-wrap gap-2.5">{explain}</div>
        ) : (
          <>
            <details className="rounded-2xl bg-row-highlight px-4 py-1 shadow-[inset_0_0_0_1px_var(--hair)]">
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary-text">
                {t('flow.gap.messages')}
              </summary>
              <Chain gap={gap} money={money} signed={signed} />
            </details>
            {explain}
          </>
        )}
      </div>
    </section>
  );
}

function Fact({
  label,
  value,
  danger = false,
}: {
  label: string;
  value: string;
  danger?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-text-2">{label}</span>
      <span className={`font-semibold tabular-nums ${danger ? 'text-danger' : ''}`}>{value}</span>
    </div>
  );
}

/**
 * The chain, top to bottom in the bank's order: the last balance that fitted, every message after
 * it (most carry no balance), a dashed line with what the balance should have been, and the bank's
 * figure that doesn't match.
 */
function Chain({
  gap,
  money,
  signed,
}: {
  gap: BalanceGap;
  money: (amount: number) => string;
  signed: (sign: Sign, amount: number) => string;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const when = (at: string) => t('flow.dayTime', { day: f.dateShort(at), time: f.time(at) });
  return (
    <ol
      aria-label={t('flow.gap.chain')}
      className="relative m-0 list-none p-0 before:absolute before:inset-y-5 before:start-[5px] before:w-px before:bg-line-2"
    >
      <Step
        node="bg-info"
        title={t('flow.gap.message', { when: when(gap.before.at) })}
        note={t('flow.gap.balance')}
        value={money(gap.before.balance)}
      />
      {gap.steps.map((step) => (
        <Step
          key={step.id}
          node={step.direction === 'in' ? 'bg-good' : 'bg-warn'}
          title={t(step.direction === 'in' ? 'flow.gap.in' : 'flow.gap.out', {
            when: when(step.at),
          })}
          note={step.balance === null ? t('flow.gap.noBalance') : t('flow.gap.balance')}
          value={signed(step.direction === 'in' ? '+' : '−', step.amount)}
          tone={step.direction === 'in' ? 'text-good' : ''}
        />
      ))}
      {gap.more_steps && (
        <li className="py-2 ps-[26px] text-sm text-text-2">{t('flow.gap.more')}</li>
      )}
      <Step
        node="bg-surface shadow-[inset_0_0_0_2px_var(--text-2)]"
        title={t('flow.gap.expected')}
        value={money(gap.expected)}
        strong
        dashed
      />
      <Step
        node="bg-danger"
        title={t('flow.gap.message', { when: when(gap.after.at) })}
        note={t('flow.gap.bankBalance')}
        value={money(gap.observed)}
        tone="text-danger"
        strong
      />
    </ol>
  );
}

function Step({
  node,
  title,
  note,
  value,
  tone = '',
  strong = false,
  dashed = false,
}: {
  node: string;
  title: string;
  note?: string;
  value: string;
  tone?: string;
  strong?: boolean;
  dashed?: boolean;
}) {
  return (
    <li
      className={`relative flex items-center gap-3.5 py-3 ${
        dashed ? 'border-t border-dashed border-line-2' : ''
      }`}
    >
      <span aria-hidden="true" className={`relative size-3 flex-none rounded-full ${node}`} />
      <span className={`flex min-w-0 flex-1 flex-col ${strong ? 'font-bold' : ''}`}>
        <span>{title}</span>
        {note && <span className="text-[13px] font-normal text-text-2">{note}</span>}
      </span>
      <span className={`tabular-nums ${strong ? 'font-bold' : ''} ${tone}`}>{value}</span>
    </li>
  );
}
