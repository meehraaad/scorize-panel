import { Notice } from '@/components/ui/Notice';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColleagueSearch } from '@/components/tasks/ColleagueSearch';
import { AmountField } from '@/components/ui/AmountField';
import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { Icon, type IconName } from '@/components/ui/Icon';
import { LazyDatePicker } from '@/components/ui/LazyDatePicker';
import { TextField } from '@/components/ui/TextField';
import { parseValue, toValue } from '@/lib/calendar';
import { useFormat } from '@/lib/i18n/useFormat';
import type { Colleague } from '@/lib/tasks/api';
import { toast } from '@/lib/toast';
import { accountsQuery, type Currency } from '../api';
import { financeError } from '../errors';
import { useFinanceFormat } from '../format';
import { ASSET_KINDS, pricesQuery, type Asset, type AssetKind, type NetWorth } from '../nextApi';
import { useNewAsset, useNewPrice, useSellAsset, type AssetWrite } from '../nextMutations';
import { SideCard } from './AccountParts';

/** Each kind's icon and tint (design board «دارایی‌ها»). */
const KIND_LOOK: Record<AssetKind, { icon: IconName; tone: string }> = {
  deposit: { icon: 'home', tone: 'bg-tint text-primary-text' },
  gold: { icon: 'coin', tone: 'bg-warn-tint text-warn' },
  crypto: { icon: 'crypto', tone: 'bg-good-tint text-good' },
  foreign_account: { icon: 'bank', tone: 'bg-danger-tint text-danger' },
  equipment: { icon: 'laptop', tone: 'bg-neutral-tint text-neutral' },
  loan: { icon: 'user', tone: 'bg-info-tint text-info' },
};

/** The mix bar's colours, in the board's order. */
const MIX_COLOR: Record<NetWorth['mix'][number]['key'], string> = {
  accounts: '#f2a9d6',
  deposit: '#d4a65c',
  gold: '#f3d79c',
  crypto: '#7fd8a6',
  foreign_account: '#8fb4f0',
  equipment: '#bdb4c3',
  loan: '#a99fb2',
};

const WORTH_PARTS = ['assets', 'receivables', 'payables'] as const;

/** «ارزش خالص شرکت»: assets + receivables − payables in the main currency, and the asset mix. */
export function NetWorthHero({ worth }: { worth: NetWorth }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const main = worth.main_currency;
  const total = worth.mix.reduce((sum, part) => sum + Math.max(part.amount, 0), 0) || 1;
  return (
    <section
      aria-label={t('stores.netWorth')}
      className="flex flex-col gap-6 rounded-[28px] bg-money-hero p-5 text-on-hero lg:px-8 lg:py-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-6">
        <div className="flex flex-col gap-2">
          <span className="text-[13px] text-on-hero-2">{t('stores.netWorth')}</span>
          <strong className="text-[44px] leading-none font-extrabold text-[#f3d79c] tabular-nums lg:text-[52px]">
            ≈ {m.money(worth.net, main)}
          </strong>
        </div>
        <dl className="m-0 flex flex-wrap items-center gap-2">
          {WORTH_PARTS.map((key, index) => (
            <div key={key} className="flex items-center gap-2">
              {index > 0 && (
                <span aria-hidden="true" className="text-on-hero-2">
                  {key === 'payables' ? '−' : '+'}
                </span>
              )}
              <div className="flex flex-col rounded-[16px] bg-white/[0.08] px-4 py-2.5">
                <dt className="text-[12px] text-on-hero-2">{t(`stores.${key}`)}</dt>
                <dd className="m-0 font-extrabold tabular-nums">{m.money(worth[key], main)}</dd>
              </div>
            </div>
          ))}
        </dl>
      </div>
      <div className="flex flex-col gap-3">
        <div
          role="img"
          aria-label={t('stores.mixLabel')}
          className="flex h-2.5 gap-0.5 overflow-hidden rounded-full"
        >
          {worth.mix.map((part) => (
            <span
              key={part.key}
              style={{
                width: `${String((Math.max(part.amount, 0) / total) * 100)}%`,
                background: MIX_COLOR[part.key],
              }}
            />
          ))}
        </div>
        <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[12px] text-on-hero-2">
          {worth.mix.map((part) => (
            <li key={part.key} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ background: MIX_COLOR[part.key] }}
              />
              {t('mixShare', {
                name: t(`stores.mix.${part.key}`),
                n: f.number(Math.round((part.amount / total) * 100)),
              })}
            </li>
          ))}
        </ul>
      </div>
      {worth.missing_rates.length > 0 && (
        <Notice tone="warn">
          {t('month.missingRates', {
            currencies: worth.missing_rates.map((code) => t(`currency.${code}`)).join('، '),
          })}
        </Notice>
      )}
      {worth.missing_prices.length > 0 && (
        <p className="m-0 text-[13px] text-hero-current">
          {t('stores.missingPrices', { symbols: f.list(worth.missing_prices) })}
        </p>
      )}
    </section>
  );
}

/** One holding as the board's card: its kind's tile, title and where; its value in its own unit
 * and ≈ the main currency; what the value rests on. */
export function HoldingCard({
  asset,
  main,
  mayChange,
  onSell,
}: {
  asset: Asset;
  main: Currency;
  mayChange: boolean;
  onSell: (asset: Asset) => void;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const look = KIND_LOOK[asset.kind];
  const priced = asset.kind === 'gold' || asset.kind === 'crypto';
  const big = priced
    ? t('stores.units', { n: f.number(Number(asset.quantity ?? 0)), symbol: asset.symbol })
    : asset.value === null
      ? t('stores.noPrice')
      : m.money(asset.value, asset.value_currency);
  const label = priced
    ? asset.price_at
      ? t('stores.value.priced', { when: f.timeAgo(asset.price_at) })
      : t('stores.noPrice')
    : asset.kind === 'equipment' || asset.kind === 'loan' || asset.kind === 'foreign_account'
      ? t(`stores.value.${asset.kind}`)
      : t('stores.value.deposit');
  const note =
    asset.kind === 'equipment'
      ? t('stores.depreciation', { percent: f.number(Number(asset.depreciation)) })
      : asset.kind === 'loan' && asset.instalment
        ? t('stores.instalment', { amount: m.money(asset.instalment, asset.currency) })
        : t('stores.fixed');
  return (
    <article
      className={`flex h-full flex-col gap-4 rounded-[22px] border border-hair bg-surface p-5 ${asset.is_active ? '' : 'opacity-60'}`}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={`flex size-11 flex-none items-center justify-center rounded-[14px] ${look.tone}`}
        >
          <Icon name={look.icon} size={20} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <strong className="truncate">{asset.title}</strong>
          <span className="truncate text-[12px] text-text-2">
            {asset.kind === 'loan' && asset.person
              ? asset.person.name
              : asset.holder || t(`stores.kind.${asset.kind}`)}
          </span>
        </span>
        {mayChange && asset.is_active && (
          <Button variant="quiet" className="h-9 px-3 text-[13px]" onClick={() => onSell(asset)}>
            {t('stores.sell')}
          </Button>
        )}
      </div>
      <div className="flex items-end justify-between gap-3">
        <span className="flex flex-col">
          <strong className="text-[20px] leading-tight font-extrabold tabular-nums">{big}</strong>
          <span className="text-[12px] text-text-2">{label}</span>
        </span>
        <span className="flex flex-col items-end">
          {asset.in_main !== null && (
            <strong className="tabular-nums">≈ {m.money(asset.in_main, main)}</strong>
          )}
          <span className="text-[12px] font-semibold text-text-2">{note}</span>
        </span>
      </div>
    </article>
  );
}

const SYMBOL_PATTERN = /^[A-Za-z0-9_]{1,16}$/;
const CURRENCIES: readonly Currency[] = ['toman', 'usd', 'eur', 'cad', 'pound'];

/** «ثبت دارایی» (mockup «صفحه‌های تازه»): its kind, what it is and where, its amount or units, and,
 * if it was bought from an account, the one «خرید دارایی» expense. */
export function AddAssetDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('finance');
  const m = useFinanceFormat();
  const accounts = useQuery(accountsQuery);
  const save = useNewAsset();
  const [kind, setKind] = useState<AssetKind>('deposit');
  const [title, setTitle] = useState('');
  const [holder, setHolder] = useState('');
  const [currency, setCurrency] = useState<Currency>('toman');
  const [amount, setAmount] = useState<number | null>(null);
  const [symbol, setSymbol] = useState('');
  const [quantity, setQuantity] = useState('');
  const [starts, setStarts] = useState(toValue(new Date(), false));
  const [depreciation, setDepreciation] = useState('2');
  const [person, setPerson] = useState<Colleague[]>([]);
  const [instalment, setInstalment] = useState<number | null>(null);
  const [payFrom, setPayFrom] = useState('');
  const [paid, setPaid] = useState<number | null>(null);
  const priced = kind === 'gold' || kind === 'crypto';
  const wallets = (accounts.data?.results ?? []).filter((account) => account.is_active);
  const ready =
    title.trim() &&
    (priced ? SYMBOL_PATTERN.test(symbol) && Number(quantity) > 0 : amount !== null) &&
    (kind !== 'loan' || person.length > 0) &&
    Boolean(payFrom) === Boolean(paid);
  const send = () => {
    if (!ready) return;
    const day = parseValue(starts);
    const body: AssetWrite = {
      kind,
      title: title.trim(),
      holder: holder.trim(),
      currency: kind === 'loan' ? 'toman' : currency,
      ...(priced ? { symbol, quantity } : { amount }),
      ...(kind === 'equipment' && day
        ? { starts: day.toLocaleDateString('en-CA'), depreciation: depreciation || '0' }
        : {}),
      ...(kind === 'loan' ? { person: person[0]?.id ?? null, instalment } : {}),
      ...(payFrom && paid ? { pay_from: Number(payFrom), paid } : {}),
    };
    save.mutate(body, {
      onSuccess: () => {
        toast.success(t('stores.dialog.saved'));
        onClose();
      },
      onError: (error) => toast.error(t(financeError(error))),
    });
  };
  return (
    <Dialog
      open
      onClose={onClose}
      guard={title.trim() !== ''}
      title={t('stores.dialog.title')}
      closeLabel={t('close')}
      footer={
        <Button
          size="lg"
          shape="rounded"
          className="w-full font-extrabold"
          disabled={!ready || save.isPending}
          onClick={send}
        >
          {t('stores.dialog.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-2.5 text-[13px] text-text-2">{t('stores.dialog.kind')}</legend>
          <div className="grid grid-cols-3 gap-2.5">
            {ASSET_KINDS.map((value) => (
              <label
                key={value}
                className="flex min-h-[72px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[16px] px-2 text-center text-[13px] font-bold shadow-[inset_0_0_0_1px_var(--line-2)] has-checked:bg-hero has-checked:text-on-hero has-checked:shadow-none has-focus-visible:outline-2 has-focus-visible:outline-focus"
              >
                <input
                  type="radio"
                  name="asset-kind"
                  className="sr-only"
                  checked={kind === value}
                  onChange={() => setKind(value)}
                />
                <Icon name={KIND_LOOK[value].icon} size={20} />
                {t(`stores.kind.${value}`)}
              </label>
            ))}
          </div>
        </fieldset>
        <TextField
          label={t('stores.dialog.name')}
          maxLength={120}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        {kind === 'loan' ? (
          <ColleagueSearch label={t('stores.dialog.person')} picked={person} onChange={setPerson} />
        ) : (
          <TextField
            label={t('stores.dialog.holder')}
            maxLength={120}
            value={holder}
            onChange={(event) => setHolder(event.target.value)}
          />
        )}
        {priced ? (
          <div className="grid gap-2.5 sm:grid-cols-2">
            <TextField
              label={t('stores.dialog.symbol')}
              hint={t('stores.dialog.symbolHint')}
              dir="ltr"
              maxLength={16}
              value={symbol}
              onChange={(event) => setSymbol(event.target.value.trim())}
            />
            <TextField
              label={t('stores.dialog.quantity')}
              dir="ltr"
              inputMode="decimal"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_9rem]">
            <AmountField
              label={t('stores.dialog.amount')}
              size="lg"
              className="text-end text-[22px] font-extrabold shadow-[inset_0_0_0_2px_var(--primary)]"
              value={amount}
              onChange={setAmount}
            />
            <SelectField
              label={t('stores.dialog.currency')}
              value={kind === 'loan' ? 'toman' : currency}
              disabled={kind === 'loan'}
              onChange={setCurrency}
              options={CURRENCIES.map((value) => ({ value, label: t(`currency.${value}`) }))}
            />
          </div>
        )}
        {kind === 'equipment' && (
          <div className="grid gap-2.5 sm:grid-cols-2">
            <LazyDatePicker
              label={t('stores.dialog.starts')}
              value={starts}
              only="past"
              onChange={setStarts}
            />
            <TextField
              label={t('stores.dialog.depreciation')}
              dir="ltr"
              inputMode="decimal"
              value={depreciation}
              onChange={(event) => setDepreciation(event.target.value)}
            />
          </div>
        )}
        {kind === 'loan' && (
          <AmountField
            label={t('stores.dialog.instalment')}
            value={instalment}
            onChange={setInstalment}
          />
        )}
        <div className="flex flex-col gap-2.5 rounded-[18px] bg-canvas p-4">
          <strong className="text-[13px]">{t('stores.dialog.paid')}</strong>
          <div className="grid gap-2 sm:grid-cols-2">
            <SelectField
              label={t('stores.dialog.payFrom')}
              hideLabel
              value={payFrom}
              onChange={setPayFrom}
              options={[
                { value: '', label: '—' },
                ...wallets.map((account) => ({
                  value: String(account.id),
                  label: m.account(account),
                })),
              ]}
            />
            <AmountField
              label={t('stores.dialog.paidAmount')}
              hideLabel
              value={paid}
              onChange={setPaid}
            />
          </div>
          <span className="text-[12px] text-text-2">{t('stores.dialog.paidHint')}</span>
        </div>
      </div>
    </Dialog>
  );
}

/** Selling a holding: the money's account and amount, one «فروش دارایی» income. */
export function SellDialog({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const { t } = useTranslation('finance');
  const m = useFinanceFormat();
  const accounts = useQuery(accountsQuery);
  const sell = useSellAsset();
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState<number | null>(null);
  const wallets = (accounts.data?.results ?? []).filter((account) => account.is_active);
  return (
    <Dialog
      open
      onClose={onClose}
      title={t('stores.sellTitle', { title: asset.title })}
      closeLabel={t('close')}
      footer={
        <Button
          size="lg"
          shape="rounded"
          className="w-full font-extrabold"
          disabled={!to || !amount || sell.isPending}
          onClick={() =>
            amount &&
            sell.mutate(
              { id: asset.id, to: Number(to), amount },
              {
                onSuccess: () => {
                  toast.success(t('stores.sold'));
                  onClose();
                },
                onError: (error) => toast.error(t(financeError(error))),
              },
            )
          }
        >
          {t('stores.sell')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <SelectField
          label={t('stores.sellTo')}
          value={to}
          onChange={setTo}
          options={[
            { value: '', label: '—' },
            ...wallets.map((account) => ({ value: String(account.id), label: m.account(account) })),
          ]}
        />
        <AmountField label={t('stores.sellAmount')} value={amount} onChange={setAmount} />
        <p className="m-0 text-[12px] leading-6 text-text-2">{t('stores.sellHint')}</p>
      </div>
    </Dialog>
  );
}

/** «قیمت‌ها»: each symbol's latest price, by hand; one missing is named, never counted as 0. */
export function PricesCard({ mayChange }: { mayChange: boolean }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const prices = useQuery(pricesQuery);
  const save = useNewPrice();
  const [open, setOpen] = useState<string | null>(null);
  const [value, setValue] = useState('');
  const [currency, setCurrency] = useState<Currency>('toman');
  if (!prices.data || prices.data.length === 0) return null;
  return (
    <SideCard
      title={t('stores.prices')}
      action={<span className="text-[12px] text-text-2">{t('stores.pricesHint')}</span>}
    >
      <ul className="m-0 flex list-none flex-col p-0">
        {prices.data.map((row) => (
          <li
            key={row.symbol}
            className="flex flex-col gap-2 border-t border-hair py-3 first:border-t-0"
          >
            <div className="flex items-center gap-3">
              <span className="flex min-w-0 flex-1 flex-col">
                <strong dir="ltr" className="self-start">
                  {row.symbol}
                </strong>
                <span
                  className={`text-[12px] ${row.price === null ? 'text-danger' : 'text-text-2'}`}
                >
                  {row.price === null || !row.at
                    ? t('stores.priceNone')
                    : t('stores.priceWhen', { when: f.timeAgo(row.at), name: row.by ?? '' })}
                </span>
              </span>
              {row.price !== null && row.currency && (
                <strong className="tabular-nums">
                  {f.number(Number(row.price))} {t(`currency.${row.currency}`)}
                </strong>
              )}
              {mayChange && open !== row.symbol && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(row.symbol);
                    setValue('');
                    setCurrency(row.currency ?? 'toman');
                  }}
                  className="min-h-11 rounded-full px-2 text-[13px] font-extrabold text-primary-text hover:underline"
                >
                  {t('stores.priceToday')}
                </button>
              )}
            </div>
            {open === row.symbol && (
              <div className="flex flex-wrap items-end gap-2 rounded-2xl bg-canvas p-3">
                <span className="min-w-36 flex-1">
                  <TextField
                    label={t('stores.priceLabel', { symbol: row.symbol })}
                    dir="ltr"
                    inputMode="decimal"
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                  />
                </span>
                <span className="w-32">
                  <SelectField
                    label={t('stores.dialog.currency')}
                    value={currency}
                    onChange={setCurrency}
                    options={CURRENCIES.map((item) => ({
                      value: item,
                      label: t(`currency.${item}`),
                    }))}
                  />
                </span>
                <Button
                  disabled={!(Number(value) > 0) || save.isPending}
                  onClick={() =>
                    save.mutate(
                      { symbol: row.symbol, price: value, currency },
                      {
                        onSuccess: () => {
                          toast.success(t('stores.priceSaved'));
                          setOpen(null);
                        },
                        onError: (error) => toast.error(t(financeError(error))),
                      },
                    )
                  }
                >
                  {t('stores.priceSave')}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </SideCard>
  );
}
