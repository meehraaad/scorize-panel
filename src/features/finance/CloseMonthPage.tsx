import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { AmountField } from '@/components/ui/AmountField';
import { Button } from '@/components/ui/Button';
import { SelectField, TextAreaField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { PageStack } from '@/components/ui/PageColumns';
import { TextField } from '@/components/ui/TextField';
import { useUser } from '@/lib/auth/session';
import { hasAnyPermission } from '@/lib/auth/roles';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { ACCOUNTS_PERMISSIONS, accountsQuery, type Currency } from './api';
import { splitProfit, wholeShare } from './closeSplit';
import { middleOf } from './monthValue';
import { CURRENCY_TINT } from './currencyTint';
import { financeError } from './errors';
import { useFinanceFormat } from './format';
import { closeQuery, type CloseData, type CloseItem, type Partner } from './nextApi';
import { useCloseMonth, useReopenMonth, useSettleItem } from './nextMutations';
import { parsePercent } from './percent';
import { settingsQuery } from './settingsApi';
import { useCloseDraftReview } from './useCloseDraftReview';

/** The balance's two columns, and the close's «آخر ماه» rows. */
const COLUMNS = [
  { key: 'in', tone: 'text-good border-good' },
  { key: 'out', tone: 'text-danger border-danger' },
] as const;
const END_ROWS = ['assets', 'receivables', 'payables'] as const;

interface Leg {
  key: string;
  partner: number;
  currency: Currency;
  wallet: string;
  /** In the leg's currency. */
  amount: number;
}

/**
 * «بستن ماه و تقسیم سود» (design board of the same name): the month's balance in the main currency
 * and the net worth at its end, each open payable paid or moved, the profit split (the reserve,
 * then each partner's share), and who is paid from which account in which currency; «بستن ماه»
 * books the payouts and locks the month. A closed month shows what was booked; a manager of every
 * account can open it again with a reason. Django: `closes/<YYYY-MM>/`.
 */
export default function CloseMonthPage() {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const { month = '' } = useParams();
  const { data } = useSuspenseQuery(closeQuery(month));
  const name = f.month(middleOf(month));
  const full = f.monthYear(middleOf(month));
  return (
    <PageStack>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <Link to="/finance" className="text-sm font-semibold text-primary-text">
            → {t('monthClose.back')}
          </Link>
          <h1 className="m-0 font-display text-[28px] font-extrabold">
            {t('monthClose.title', { month: full })}
          </h1>
        </div>
        {data.state !== 'closed' && <Steps data={data} />}
      </div>
      {data.state === 'closed' ? (
        <Closed data={data} name={name} full={full} />
      ) : (
        <Draft key={data.month} data={data} name={name} />
      )}
    </PageStack>
  );
}

function Steps({ data }: { data: CloseData }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const open = (data.items ?? []).filter((item) => item.outcome === null).length;
  const steps = [
    { key: 'balance', done: true },
    { key: 'items', done: open === 0, current: open > 0 },
    { key: 'split', done: false, current: open === 0 },
    { key: 'pay', done: false },
  ] as const;
  return (
    <ol aria-label={t('monthClose.stepsLabel')} className="m-0 flex list-none flex-wrap gap-2 p-0">
      {steps.map((step, index) => (
        <li
          key={step.key}
          aria-current={'current' in step && step.current ? 'step' : undefined}
          className={`flex h-10 items-center gap-2 rounded-full ps-1.5 pe-4 text-sm font-semibold ${
            step.done
              ? 'bg-good-tint text-good'
              : 'current' in step && step.current
                ? 'bg-hero text-on-hero'
                : 'bg-surface text-text-2'
          }`}
        >
          <span
            className={`flex size-7 items-center justify-center rounded-full text-[12px] font-bold ${
              step.done
                ? 'bg-good text-white'
                : 'current' in step && step.current
                  ? 'bg-hero-accent text-hero'
                  : 'bg-canvas'
            }`}
          >
            {step.done ? <Icon name="check" size={14} /> : f.number(index + 1)}
          </span>
          {t(`monthClose.steps.${step.key}`)}
        </li>
      ))}
    </ol>
  );
}

function Balance({ figures, name }: { figures: NonNullable<CloseData['figures']>; name: string }) {
  const { t } = useTranslation('finance');
  const m = useFinanceFormat();
  const main = figures.currency;
  const side = (lines: Record<string, number>, label: (key: string) => string) =>
    Object.entries(lines)
      .sort((a, b) => b[1] - a[1])
      .map(([key, amount]) => ({ key, label: label(key), amount }));
  const income = side(figures.in, (key) => t(`month.sources.${key}`, { defaultValue: key }));
  const costs = side(figures.out, (key) => t(`category.${key}`, { defaultValue: key }));
  const real = Object.entries(figures.per_currency)
    .map(([currency, row]) => m.money(row.in - row.out, currency as Currency))
    .join(' · ');
  const worth = figures.net_worth;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <section
        aria-labelledby="close-balance"
        className="flex flex-col gap-5 rounded-[26px] border border-hair bg-surface p-5 lg:p-6"
      >
        <h2 id="close-balance" className="m-0 text-[17px] font-extrabold">
          {t('monthClose.balance', { month: name })}{' '}
          <span className="text-[13px] font-normal text-text-2">
            · {t('monthClose.balanceHint')}
          </span>
        </h2>
        {figures.missing_rates.length > 0 && (
          <Notice tone="warn">
            {t('month.missingRates', {
              currencies: figures.missing_rates.map((code) => t(`currency.${code}`)).join('، '),
            })}
          </Notice>
        )}
        <div className="grid gap-6 sm:grid-cols-2">
          {COLUMNS.map(({ key, tone }) => ({
            key,
            tone,
            title: t(key === 'in' ? 'monthClose.income' : 'monthClose.costs'),
            rows: key === 'in' ? income : costs,
            total: key === 'in' ? figures.total_in : figures.total_out,
          })).map((column) => (
            <div key={column.key} className="flex flex-col">
              <div
                className={`flex justify-between border-b-2 pb-2 text-[13px] font-bold ${column.tone}`}
              >
                <span>{column.title}</span>
                <span className="tabular-nums">{m.money(column.total, main)}</span>
              </div>
              {column.rows.map((row) => (
                <div
                  key={row.key}
                  className="flex justify-between border-b border-hair py-2.5 text-sm"
                >
                  <span>{row.label}</span>
                  <strong className="tabular-nums">{m.money(row.amount, main)}</strong>
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between rounded-[18px] bg-money-hero px-5 py-4 text-on-hero">
          <span className="font-bold">{t('monthClose.profit', { month: name })}</span>
          <strong className="text-[26px] font-extrabold text-[#7fd8a6] tabular-nums">
            {m.signed(figures.profit < 0 ? '−' : '+', Math.abs(figures.profit), main)}
          </strong>
        </div>
        {real && (
          <p className="m-0 text-[12px] text-text-2">{t('monthClose.real', { list: real })}</p>
        )}
      </section>
      <section
        aria-labelledby="close-end"
        className="flex flex-col gap-1 rounded-[26px] border border-hair bg-surface p-5 lg:p-6"
      >
        <h2 id="close-end" className="m-0 mb-3 text-[17px] font-extrabold">
          {t('monthClose.end', { month: name })}
        </h2>
        {END_ROWS.map((key) => ({ key, amount: worth[key] })).map((row) => (
          <div key={row.key} className="flex justify-between border-b border-hair py-3 text-sm">
            <span>{t(`monthClose.${row.key}`)}</span>
            <strong className="tabular-nums">{m.money(row.amount, worth.main_currency)}</strong>
          </div>
        ))}
        <div className="mt-3 flex justify-between rounded-[16px] bg-tint px-4 py-3.5 text-primary-text">
          <strong>{t('monthClose.netWorth')}</strong>
          <strong className="text-lg tabular-nums">
            {m.money(worth.net, worth.main_currency)}
          </strong>
        </div>
      </section>
    </div>
  );
}

function Items({ data, month, editable }: { data: CloseData; month: string; editable: boolean }) {
  const { t } = useTranslation('finance');
  const m = useFinanceFormat();
  const settle = useSettleItem(month);
  const items = data.items ?? [];
  const send = (item: CloseItem, outcome: 'paid' | 'moved') =>
    settle.mutate(
      { kind: item.kind, ref: item.ref, outcome, note: '' },
      {
        onSuccess: () => toast.success(t('monthClose.settled')),
        onError: (error) => toast.error(t(financeError(error))),
      },
    );
  return (
    <section
      aria-labelledby="close-items"
      className="flex flex-col overflow-hidden rounded-[26px] border border-hair bg-surface"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-5 pb-4 lg:px-6">
        <h2 id="close-items" className="m-0 text-[17px] font-extrabold">
          {t('monthClose.items')}
        </h2>
        <span className="text-[13px] text-text-2">{t('monthClose.itemsHint')}</span>
      </div>
      {items.length === 0 ? (
        <p className="m-0 px-6 pb-5 text-sm text-text-2">{t('monthClose.noItems')}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {items.map((item) => (
            <li
              key={`${item.kind}-${String(item.ref)}`}
              className="flex min-h-[68px] flex-wrap items-center gap-3 border-t border-hair px-5 py-3 lg:px-6"
            >
              <span
                aria-hidden="true"
                className={`flex size-8 flex-none items-center justify-center rounded-full text-sm font-bold ${
                  item.outcome === 'paid'
                    ? 'bg-good-tint text-good'
                    : item.outcome === 'moved'
                      ? 'bg-info-tint text-info'
                      : 'bg-warn-tint text-warn'
                }`}
              >
                <Icon
                  name={
                    item.outcome === 'paid'
                      ? 'check'
                      : item.outcome === 'moved'
                        ? 'chevronEnd'
                        : 'alert'
                  }
                  size={15}
                />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <strong className="truncate">{item.title}</strong>
                <span className="text-[12px] text-text-2">{t(`monthClose.kind.${item.kind}`)}</span>
              </span>
              {item.kind !== 'receipts' && (
                <strong className="min-w-32 tabular-nums">
                  {m.money(item.amount, item.currency)}
                </strong>
              )}
              {item.kind === 'receipts' ? (
                <Link
                  to="/finance/transactions?tab=waiting"
                  className="min-w-36 text-[13px] font-bold text-primary-text"
                >
                  {t('monthClose.decide')}
                </Link>
              ) : item.outcome ? (
                <span
                  className={`min-w-36 text-[13px] font-bold ${item.outcome === 'paid' ? 'text-good' : 'text-info'}`}
                >
                  {t(`monthClose.outcome.${item.outcome}`)}
                  {item.by && ` · ${item.by}`}
                </span>
              ) : editable ? (
                <span className="flex gap-2">
                  <Button
                    shape="rounded"
                    disabled={settle.isPending}
                    onClick={() => send(item, 'paid')}
                  >
                    {t('monthClose.paidNow')}
                  </Button>
                  <Button
                    variant="outline"
                    shape="rounded"
                    disabled={settle.isPending}
                    onClick={() => send(item, 'moved')}
                  >
                    {t('monthClose.move')}
                  </Button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Draft({ data, name }: { data: CloseData; name: string }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const user = useUser();
  const accounts = useQuery({
    ...accountsQuery,
    enabled:
      data.wallets === undefined && data.may_close && hasAnyPermission(user, ACCOUNTS_PERMISSIONS),
  });
  const settings = useQuery(settingsQuery);
  const close = useCloseMonth(data.month);
  const figures = data.figures;
  const defaultReserve = String(Number(data.reserve_percent));
  const [reserveOverride, setReserveOverride] = useState<string | null>(null);
  const reserve = reserveOverride ?? defaultReserve;
  const main = figures?.currency ?? 'usd';
  const hundredths = parsePercent(reserve);
  const percent = hundredths === null ? null : hundredths / 100;
  const original = Number(data.reserve_percent);
  const split =
    data.split && (percent === null || percent === original)
      ? data.split
      : splitProfit(figures?.profit ?? 0, percent ?? original, data.shares ?? {});
  const partners = new Map(data.partners.map((partner) => [String(partner.id), partner]));
  /** Main-currency units → a currency's, at today's rate (null: no rate). */
  const fromMain = (amount: number, currency: Currency) => {
    if (currency === main) return amount;
    const rate = settings.data?.rates.find((row) => row.currency === currency)?.per_main;
    return rate ? Math.round(amount * rate) : null;
  };
  const wallets = (data.wallets ?? accounts.data?.results ?? []).filter(
    (account) => account.is_active,
  );
  const defaultWallet = (currency: Currency) =>
    String(
      (
        wallets.find((account) => account.currency === currency && account.is_default) ??
        wallets.find((account) => account.currency === currency)
      )?.id ?? '',
    );
  const computed = Object.entries(split.partners).flatMap(([id, share]) => {
    // After a reopen, what the earlier close paid stays paid: only the rest is owed now.
    const amount = share - (data.paid?.[id] ?? 0);
    if (amount <= 0) return [];
    const partner = partners.get(id);
    const preference = partner?.preference.length
      ? partner.preference
      : [{ currency: main, share: 100 }];
    let given = 0;
    return preference.map((leg, index): Leg => {
      const inMain =
        index === preference.length - 1 ? amount - given : wholeShare(amount, leg.share);
      given += inMain;
      const wallet = defaultWallet(leg.currency);
      const payout = fromMain(inMain, leg.currency) ?? 0;
      return {
        key: [id, index, leg.currency, wallet, payout, amount, leg.share].join('/'),
        partner: Number(id),
        currency: leg.currency,
        wallet,
        amount: payout,
      };
    });
  });
  const [edits, setEdits] = useState<Record<string, Partial<Pick<Leg, 'wallet' | 'amount'>>>>({});
  const review = useCloseDraftReview(
    data,
    reserveOverride !== null || Object.keys(edits).length > 0,
  );
  const legs = computed.map((leg) => ({ ...leg, ...edits[leg.key] }));
  const open = (data.items ?? []).filter((item) => item.outcome === null).length;
  const perAccount = new Map<string, number>();
  for (const leg of legs)
    perAccount.set(leg.wallet, (perAccount.get(leg.wallet) ?? 0) + leg.amount);
  const ready =
    percent !== null &&
    !review.needsReview &&
    open === 0 &&
    !figures?.missing_rates.length &&
    data.may_close &&
    legs.every(
      (leg) =>
        leg.amount > 0 &&
        wallets.some(
          (wallet) => String(wallet.id) === leg.wallet && wallet.currency === leg.currency,
        ),
    );
  const send = () => {
    if (!ready) return;
    close.mutate(
      {
        reserve_percent: String(percent),
        legs: legs.map((leg) => ({
          partner: leg.partner,
          wallet: Number(leg.wallet),
          amount: leg.amount,
        })),
      },
      {
        onSuccess: () => toast.success(t('monthClose.closed', { month: name })),
        onError: (error) => toast.error(t(financeError(error))),
      },
    );
  };

  return (
    <>
      {data.needs_check && (
        <Notice tone="warn">
          {t('monthClose.needsCheck', { reason: data.reopen_reason ?? '' })}
        </Notice>
      )}
      {figures && <Balance figures={figures} name={name} />}
      <Items data={data} month={data.month} editable={data.may_close} />

      <section
        aria-labelledby="close-split"
        className="flex flex-col gap-5 rounded-[26px] border border-hair bg-surface p-5 lg:p-6"
      >
        <h2 id="close-split" className="m-0 text-[17px] font-extrabold">
          {t('monthClose.split')}
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-col rounded-[16px] bg-canvas px-4 py-3">
            <span className="text-[12px] text-text-2">
              {t('monthClose.profit', { month: name })}
            </span>
            <strong className="text-lg tabular-nums">{m.money(figures?.profit ?? 0, main)}</strong>
          </div>
          <span aria-hidden="true" className="text-text-2">
            −
          </span>
          <div className="flex items-center gap-3 rounded-[16px] px-4 py-2 shadow-[inset_0_0_0_1px_var(--line-2)]">
            <span className="flex flex-col">
              <span className="text-[12px] text-text-2">{t('monthClose.reserve')}</span>
              <span className="text-sm tabular-nums">{m.money(split.reserve, main)}</span>
            </span>
            <span className="w-24">
              <TextField
                label={t('monthClose.reservePercent')}
                hideLabel
                dir="ltr"
                inputMode="decimal"
                value={reserve}
                disabled={!data.may_close}
                error={percent === null ? t('monthClose.invalidReserve') : undefined}
                onChange={(event) => {
                  review.beginEdit();
                  setReserveOverride(
                    event.target.value === defaultReserve ? null : event.target.value,
                  );
                  setEdits({});
                }}
                trailing={<span className="px-2 text-text-2">٪</span>}
              />
            </span>
          </div>
          <span aria-hidden="true" className="text-text-2">
            =
          </span>
          <div className="flex flex-col rounded-[16px] bg-hero px-4 py-3 text-on-hero">
            <span className="text-[12px] text-on-hero-2">{t('monthClose.distributable')}</span>
            <strong className="text-lg text-hero-current tabular-nums">
              {m.money(split.distributable, main)}
            </strong>
          </div>
        </div>
        {Object.keys(data.shares ?? {}).length === 0 ? (
          <Notice tone="warn">
            {t('monthClose.noShares')}{' '}
            <Link to="/finance/settings/partners" className="font-bold underline">
              {t('sections.partners')}
            </Link>
          </Notice>
        ) : (figures?.profit ?? 0) <= 0 ? (
          <p className="m-0 text-sm text-text-2">{t('monthClose.noProfit')}</p>
        ) : (
          <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-4">
            {Object.entries(split.partners).map(([id, amount]) => {
              const partner = partners.get(id);
              const percent = Number(data.shares?.[id] ?? 0);
              return (
                <li key={id} className="flex flex-col gap-3 rounded-[20px] border border-hair p-4">
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="flex size-10 items-center justify-center rounded-full bg-hero font-bold text-on-hero"
                    >
                      {partner?.name.slice(0, 1)}
                    </span>
                    <span className="flex flex-1 flex-col">
                      <strong>{partner?.name}</strong>
                      <span className="text-[12px] text-text-2">
                        {partner && t(`partners.role.${partner.role}`)}
                      </span>
                    </span>
                    <strong className="text-primary-text tabular-nums">
                      {t('percent', { n: f.number(percent) })}
                    </strong>
                  </div>
                  <div className="h-1.5 rounded-full bg-track" aria-hidden="true">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${String(percent)}%` }}
                    />
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[12px] text-text-2">
                      {partner &&
                        t('monthClose.preference', {
                          list: partner.preference
                            .map(
                              (leg) => `${t(`currency.${leg.currency}`)} ${f.number(leg.share)}٪`,
                            )
                            .join('، '),
                        })}
                    </span>
                    <strong className="text-lg tabular-nums">{m.money(amount, main)}</strong>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {legs.length > 0 && (
        <section
          aria-labelledby="close-pay"
          className="flex flex-col gap-4 rounded-[26px] border border-hair bg-surface p-5 lg:p-6"
        >
          <div className="flex flex-col gap-1">
            <h2 id="close-pay" className="m-0 text-[17px] font-extrabold">
              {t('monthClose.pay')}
            </h2>
            <p className="m-0 text-[13px] text-text-2">{t('monthClose.payHint')}</p>
          </div>
          {[...new Set(legs.map((leg) => leg.partner))].map((partnerId) => (
            <div
              key={partnerId}
              className="flex flex-col gap-2 rounded-[20px] bg-canvas p-3 sm:flex-row sm:items-start"
            >
              <div className="flex min-w-32 flex-col px-2 py-1">
                <strong>{partners.get(String(partnerId))?.name}</strong>
                <span className="text-primary-text tabular-nums">
                  {m.money(split.partners[String(partnerId)] ?? 0, main)}
                </span>
              </div>
              <ul className="m-0 flex flex-1 list-none flex-col gap-2 p-0">
                {legs.map((leg) =>
                  leg.partner === partnerId ? (
                    <li
                      key={leg.key}
                      className="flex flex-wrap items-end gap-2 rounded-[14px] bg-surface p-2.5"
                    >
                      <span
                        className={`self-center rounded-full px-2.5 py-1 text-[12px] font-bold ${CURRENCY_TINT[leg.currency]}`}
                      >
                        {t(`currency.${leg.currency}`)}
                      </span>
                      <span className="min-w-48 flex-1">
                        <SelectField
                          label={t('monthClose.from')}
                          hideLabel
                          value={leg.wallet}
                          disabled={!data.may_close}
                          onChange={(wallet) => {
                            review.beginEdit();
                            setEdits((old) => ({ ...old, [leg.key]: { ...old[leg.key], wallet } }));
                          }}
                          options={[
                            { value: '', label: '—' },
                            ...wallets
                              .filter((account) => account.currency === leg.currency)
                              .map((account) => ({
                                value: String(account.id),
                                label: account.title,
                              })),
                          ]}
                        />
                      </span>
                      <span className="w-44">
                        <AmountField
                          label={t('monthClose.legAmount')}
                          hideLabel
                          dir="ltr"
                          value={leg.amount || null}
                          disabled={!data.may_close}
                          onChange={(amount) => {
                            review.beginEdit();
                            setEdits((old) => ({
                              ...old,
                              [leg.key]: { ...old[leg.key], amount: amount ?? 0 },
                            }));
                          }}
                        />
                      </span>
                    </li>
                  ) : null,
                )}
              </ul>
            </div>
          ))}
          <div className="flex flex-col gap-2 rounded-[20px] border border-dashed border-line-3 p-4">
            <strong className="text-sm">{t('monthClose.perAccount')}</strong>
            <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2 lg:grid-cols-4">
              {[...perAccount.entries()].map(([wallet, amount]) => {
                const account = wallets.find((item) => String(item.id) === wallet);
                return (
                  <li key={wallet} className="flex flex-col rounded-[14px] bg-canvas px-4 py-3">
                    <span className="text-[12px] text-text-2">{account?.title ?? '—'}</span>
                    <strong className="tabular-nums">
                      {account ? m.money(amount, account.currency) : f.number(amount)}
                    </strong>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-money-hero px-5 py-4 text-on-hero shadow-lg">
        {review.needsReview ? (
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <Notice tone="warn">
              {t('monthClose.draftChanged', { reserve: f.number(original) })}
            </Notice>
            <Button
              variant="light"
              onClick={() => {
                const currentKeys = new Set(computed.map((leg) => leg.key));
                setEdits((old) =>
                  Object.fromEntries(Object.entries(old).filter(([key]) => currentKeys.has(key))),
                );
                review.acknowledge();
              }}
            >
              {t('monthClose.draftReviewed')}
            </Button>
          </div>
        ) : (
          <span className="flex flex-col">
            <strong>
              {open > 0 ? t('monthClose.openLeft', { n: f.number(open) }) : t('monthClose.ready')}
            </strong>
            <span className="text-[13px] text-on-hero-2">
              {data.may_close
                ? open > 0
                  ? t('monthClose.openLeftHint')
                  : t('monthClose.readyHint')
                : t('monthClose.readOnly')}
            </span>
          </span>
        )}
        <Button
          variant="light"
          size="lg"
          shape="rounded"
          disabled={!ready || close.isPending}
          onClick={send}
        >
          {t('monthClose.close', { month: name })}
        </Button>
      </div>
    </>
  );
}

function Closed({ data, name, full }: { data: CloseData; name: string; full: string }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const reopen = useReopenMonth(data.month);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const partners = new Map<number, Partner>(data.partners.map((partner) => [partner.id, partner]));
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-good-tint px-5 py-4 text-good">
        <strong className="flex items-center gap-2">
          <Icon name="lock" size={18} />
          {t('monthClose.isClosed', {
            month: full,
            name: data.closed_by ?? '',
            when: data.closed_at ? f.dateShort(data.closed_at) : '',
          })}
        </strong>
        {data.may_reopen && (
          <Button variant="outline" onClick={() => setAsking(true)}>
            {t('monthClose.reopen')}
          </Button>
        )}
      </div>
      {data.snapshot && <Balance figures={data.snapshot} name={name} />}
      <section
        aria-labelledby="close-payouts"
        className="flex flex-col overflow-hidden rounded-[26px] border border-hair bg-surface"
      >
        <h2 id="close-payouts" className="m-0 px-6 pt-5 pb-4 text-[17px] font-extrabold">
          {t('monthClose.payouts')}
        </h2>
        <ul className="m-0 flex list-none flex-col p-0">
          {(data.payouts ?? []).map((payout, index) => (
            <li key={index} className="flex items-center gap-3 border-t border-hair px-6 py-3">
              <strong className="flex-1">{partners.get(payout.partner)?.name}</strong>
              <span className="text-[13px] text-text-2">{payout.wallet_name}</span>
              <strong className="tabular-nums">{m.money(payout.amount, payout.currency)}</strong>
            </li>
          ))}
        </ul>
      </section>
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        title={t('monthClose.reopenTitle', { month: full })}
        closeLabel={t('close')}
        footer={
          <Button
            variant="danger"
            disabled={reason.trim().length < 5 || reopen.isPending}
            onClick={() =>
              reopen.mutate(reason.trim(), {
                onSuccess: () => {
                  toast.success(t('monthClose.reopened'));
                  setAsking(false);
                },
                onError: (error) => toast.error(t(financeError(error))),
              })
            }
          >
            {t('monthClose.reopen')}
          </Button>
        }
      >
        <TextAreaField
          label={t('monthClose.reopenHint')}
          rows={3}
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </Dialog>
    </>
  );
}
