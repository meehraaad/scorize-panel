import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon } from '@/components/ui/Icon';
import { useFormat } from '@/lib/i18n/useFormat';
import type { Currency } from '../api';
import type { OverviewAccount, OverviewData } from '../boardApi';
import { TONE_CLASS, type cardTones } from '../cardTone';
import { useFinanceFormat } from '../format';
import { useBalance } from '../useBalance';

type Tones = ReturnType<typeof cardTones>;

/** The person's initials for a round mark («م‌ع»). */
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('‌');

/** Points of a line through `values` in a `width` × `height` box, zero always inside it. */
function points(values: number[], width: number, height: number, pad: number) {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const span = high - low || 1;
  const y = (value: number) => pad + (height - 2 * pad) * (1 - (value - low) / span);
  const x = (index: number) => (values.length > 1 ? (index * width) / (values.length - 1) : width);
  return {
    line: values
      .map((value, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)} ${y(value).toFixed(1)}`)
      .join(' '),
    zero: y(0),
    end: { x: x(values.length - 1), y: y(values.at(-1) ?? 0) },
  };
}

/**
 * The card's small line: our balance at the end of each day of this month, the earliest at the
 * start side (mirrored in RTL), the dashed zero line under it, red once it falls below zero.
 */
export function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const { line, zero } = points(values, 120, 34, 3);
  const below = Math.min(...values) < 0;
  return (
    <svg
      viewBox="0 0 120 34"
      width="120"
      height="34"
      aria-hidden="true"
      className="flex-none rtl:-scale-x-100"
    >
      <line x1="0" x2="120" y1={zero} y2={zero} className="stroke-line-3" strokeDasharray="2 3" />
      <path
        d={line}
        fill="none"
        strokeWidth="1.8"
        strokeLinejoin="round"
        strokeLinecap="round"
        className={below ? 'stroke-danger' : 'stroke-text'}
      />
    </svg>
  );
}

/**
 * «ماندهٔ این ماه، روز به روز» on one account's page: the month's closing balances as an area,
 * plum above zero and the danger tint below it, today's point marked.
 */
export function BalanceCurve({ values, currency }: { values: number[]; currency: Currency }) {
  const { t } = useTranslation('finance');
  const balance = useBalance();
  const id = useId();
  if (values.length < 2) return null;
  const width = 720;
  const height = 200;
  const { line, zero, end } = points(values, width, height, 14);
  const area = `${line} L${end.x.toFixed(1)} ${zero.toFixed(1)} L0 ${zero.toFixed(1)} Z`;
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-2.5 rounded-[26px] border border-hair bg-surface px-5 pt-5 pb-4 lg:px-6"
    >
      <h2 id={`${id}-title`} className="m-0 font-display text-[17px] font-extrabold">
        {t('account.curve')}
      </h2>
      <svg
        viewBox={`0 0 ${String(width)} ${String(height)}`}
        role="img"
        aria-label={t('account.curveLabel', {
          from: balance(values[0] ?? 0, currency),
          to: balance(values.at(-1) ?? 0, currency),
        })}
        className="block h-auto w-full rtl:-scale-x-100"
      >
        <defs>
          <clipPath id={`${id}-above`}>
            <rect x="0" y="0" width={width} height={zero} />
          </clipPath>
          <clipPath id={`${id}-below`}>
            <rect x="0" y={zero} width={width} height={height} />
          </clipPath>
        </defs>
        <path d={area} className="fill-tint" clipPath={`url(#${id}-above)`} />
        <path d={area} className="fill-danger-tint" clipPath={`url(#${id}-below)`} />
        <line
          x1="0"
          x2={width}
          y1={zero}
          y2={zero}
          className="stroke-text-3"
          strokeDasharray="3 4"
        />
        <path
          d={line}
          fill="none"
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
          className="stroke-text"
        />
        <circle
          cx={end.x}
          cy={end.y}
          r="5"
          strokeWidth="2"
          className={`stroke-surface ${(values.at(-1) ?? 0) < 0 ? 'fill-danger' : 'fill-primary'}`}
        />
      </svg>
      <div className="flex justify-between text-[12px] text-text-3">
        <span>{t('account.monthStart')}</span>
        <span>{t('account.today')}</span>
      </div>
    </section>
  );
}

/**
 * The thin rail under the total: each account's and each cash currency's share of all the money
 * (in the main currency), in its card's colour; an account below zero is a short striped piece.
 */
export function MoneyRail({ data, tones }: { data: OverviewData; tones: Tones }) {
  const { t } = useTranslation('finance');
  const pieces = [
    ...data.accounts.map((row) => ({
      key: `account-${String(row.account.id)}`,
      name: row.account.name,
      share: row.in_main ?? 0,
      below: row.balance < 0,
      tone: TONE_CLASS[tones.get(row.account.id) ?? 'wine'],
    })),
    ...data.cash.currencies.map((cash) => ({
      key: `cash-${cash.currency}`,
      name: `${t('assets.railCash')} · ${t(`currency.${cash.currency}`)}`,
      share: cash.in_main ?? 0,
      below: false,
      tone: 'bg-amber',
    })),
  ].filter((piece) => piece.below || piece.share > 0);
  if (pieces.length < 2) return null;
  const shown = [...pieces.filter((piece) => !piece.below)].sort((a, b) => b.share - a.share);
  const all = [...shown, ...pieces.filter((piece) => piece.below)];
  return (
    <figure className="m-0 flex flex-col gap-2.5" aria-label={t('assets.rail')}>
      <div className="flex h-3.5 items-stretch gap-[3px]" aria-hidden="true">
        {all.map((piece) => (
          <span
            key={piece.key}
            style={{ flexGrow: piece.below ? 0 : piece.share }}
            className={`min-w-3.5 basis-0 rounded-[4px] ${piece.below ? 'bg-danger' : piece.tone}`}
          />
        ))}
      </div>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-text-2">
        {all.map((piece) => (
          <span key={piece.key} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`size-2 rounded-[2px] ${piece.below ? 'bg-danger' : piece.tone}`}
            />
            {piece.below ? `${piece.name} · ${t('assets.belowShort')}` : piece.name}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

/**
 * One bank account as a card in a wallet: its name first, its state, our balance big and light,
 * ≈ the main currency, holder and bank; under it this month's line, money in and out, and whether
 * it sells and confirms by itself. On a phone the cards stack and show only their top edge, the
 * last one whole (`stacked`), like a wallet.
 */
export function WalletCard({
  row,
  main,
  tone,
}: {
  row: OverviewAccount;
  main: Currency;
  tone: string;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const balance = useBalance();
  const { account } = row;
  const below = row.balance < 0;
  const state = below
    ? t('assets.belowShort')
    : row.check === 'gap'
      ? t('assets.gapShort', {
          amount: m.short('', Math.abs(row.difference ?? 0), account.currency),
        })
      : t(`assets.check.${row.check}`);
  const pill = below
    ? 'bg-danger-tint text-danger'
    : row.check === 'gap'
      ? 'bg-warn-tint text-warn'
      : 'bg-white/16 text-white';
  const dot = below
    ? 'bg-danger'
    : row.check === 'gap'
      ? 'bg-amber'
      : row.check === 'ok'
        ? 'bg-good'
        : 'bg-white/50';
  return (
    <Link
      to={`/finance/accounts/${String(account.id)}`}
      className="group flex flex-col gap-3.5 rounded-[24px] text-text focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
    >
      <div
        className={`relative flex h-[212px] flex-col justify-between overflow-hidden rounded-[22px] px-5 py-[18px] text-white shadow-lg transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none sm:aspect-[1.6] sm:h-auto sm:px-6 sm:py-[22px] ${tone}`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <strong className="min-w-0 truncate text-[16px] font-bold sm:text-[17px]">
            {account.name}
          </strong>
          <span
            className={`inline-flex flex-none items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold max-sm:hidden ${pill}`}
          >
            <span aria-hidden="true" className={`size-1.5 rounded-full ${dot}`} />
            {state}
          </span>
          <span className="inline-flex flex-none items-center gap-1.5 text-[15px] font-medium tabular-nums sm:hidden">
            <span aria-hidden="true" className={`size-1.5 rounded-full ${dot}`} />
            {m.short(below ? '−' : '', Math.abs(row.balance), account.currency)}
          </span>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-[30px] leading-[1.1] font-extralight tracking-tight tabular-nums sm:text-[34px]">
            {balance(row.balance, account.currency)}
          </span>
          <span className="truncate text-[13px] text-white/75 tabular-nums">
            {[
              account.currency !== main && row.in_main !== null
                ? `≈ ${balance(row.in_main, main)}`
                : null,
              below ? t('assets.belowShort') : null,
              row.is_default ? t('assets.default') : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          {main !== 'toman' && row.in_toman != null && (
            <span className="truncate text-[13px] text-white tabular-nums">
              ≈ {balance(row.in_toman, 'toman')}
            </span>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 text-[12px] text-white/80">
          <span className="inline-flex min-w-0 items-center gap-2">
            {row.holder && (
              <>
                <span
                  aria-hidden="true"
                  className="flex size-6 flex-none items-center justify-center rounded-full bg-white/20 text-[10px] font-bold text-white"
                >
                  {initials(row.holder.name)}
                </span>
                <span className="truncate">{row.holder.name}</span>
              </>
            )}
          </span>
          <span className="flex-none">{account.bank}</span>
        </div>
      </div>
      <div className="flex items-center gap-4 px-1.5 max-sm:hidden">
        <Sparkline values={row.trend ?? []} />
        <span className="flex flex-1 flex-col gap-0.5 text-[12px] text-text-2">
          <span>
            {t('assets.inThisMonth')}{' '}
            <b className="font-semibold text-good tabular-nums">
              {m.short('', row.in, account.currency)}
            </b>
          </span>
          <span>
            {t('assets.outThisMonth')}{' '}
            <b className="font-semibold text-text tabular-nums">
              {m.short('', row.out, account.currency)}
            </b>
          </span>
        </span>
        <span className="flex gap-1.5">
          {row.sellable && (
            <span
              title={t('assets.tags.sellable')}
              className="flex size-8 items-center justify-center rounded-[10px] bg-surface text-primary-text"
            >
              <Icon name="card" size={16} />
              <span className="sr-only">{t('assets.tags.sellable')}</span>
            </span>
          )}
          {row.auto_settle && (
            <span
              title={t('assets.tags.auto', { amount: m.toman(row.auto_settle_max) })}
              className="flex size-8 items-center justify-center rounded-[10px] bg-surface text-good"
            >
              <Icon name="check" size={16} />
              <span className="sr-only">
                {t('assets.tags.auto', { amount: m.toman(row.auto_settle_max) })}
              </span>
            </span>
          )}
          {row.phones > 0 && (
            <span
              title={t('assets.tags.phones', { n: f.number(row.phones) })}
              className="flex size-8 items-center justify-center rounded-[10px] bg-surface text-text-2"
            >
              <Icon name="phone" size={16} />
              <span className="sr-only">
                {t('assets.tags.phones', { n: f.number(row.phones) })}
              </span>
            </span>
          )}
        </span>
      </div>
    </Link>
  );
}

/** A tile of «منتظر نگاه شما»: an account below zero or one that disagrees with its bank. */
export function NeedTile({
  to,
  tone,
  icon,
  title,
  text,
}: {
  to: string;
  tone: 'danger' | 'warn';
  icon: 'alert' | 'bank';
  title: string;
  text: string;
}) {
  return (
    <Link
      to={to}
      className="flex min-h-11 items-center gap-3.5 rounded-[22px] border border-hair bg-surface px-5 py-4 text-text hover:shadow-lg focus-visible:outline-2 focus-visible:outline-focus"
    >
      <span
        aria-hidden="true"
        className={`flex size-11 flex-none items-center justify-center rounded-[14px] ${
          tone === 'danger' ? 'bg-danger-tint text-danger' : 'bg-warn-tint text-warn'
        }`}
      >
        <Icon name={icon} size={22} />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <strong className="text-[15px] font-semibold">{title}</strong>
        <span className="text-[13px] text-text-2">{text}</span>
      </span>
    </Link>
  );
}
