import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { PickChip } from '@/components/tasks/CalendarSlots';
import { AmountField } from '@/components/ui/AmountField';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { ApiError } from '@/lib/api/client';
import { FilterTabs } from '@/components/ui/Filters';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { Bone, SkeletonRows } from '@/components/ui/Skeleton';
import { WeekCalendar } from '@/components/ui/WeekCalendar';
import { addDays, weekOf, weekStart } from '@/lib/calendar';
import { useCalendar } from '@/lib/i18n/useCalendar';
import { useFormat } from '@/lib/i18n/useFormat';
import { useDisplayName } from '@/lib/i18n/useDisplayName';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import {
  productsQuery,
  productSlotsQuery,
  quoteQuery,
  useSell,
  type CustomerData,
  type PaymentMethod,
  type Product,
  type ProductCategory,
  type QuoteInput,
} from '../api';
import { useSalesFormat } from '../format';
import { toast } from '@/lib/toast';
import { SaleCard } from './SaleCard';
import { SaleHandoff, type MadeSale } from './SaleHandoff';

const CATEGORIES = ['consultation', 'writing', 'package', 'event'] as const;
/** The dialog's first tab: every product, by kind. */
export type SellStart = ProductCategory | 'all';
/** Products don't say a session's length yet: blocks are drawn an hour long. */
const SESSION_MINUTES = 60;
/** Wait for typing to pause before pricing the agreed amount again. */
const AGREED_DELAY_MS = 400;

const METHODS = ['online', 'receipt'] as const satisfies readonly PaymentMethod[];

const codeOf = (error: unknown) =>
  error instanceof ApiError ? (error.body as { code?: unknown } | null)?.code : undefined;

/**
 * Sell a product from the customer page, in the customer's name (canvas "Seller invoice flow",
 * Main): the basket, then the invoice total the seller agreed with the customer (the standard price
 * until they change it), the wallet credit taken from it, and what is left to pay. Every number is
 * the server's: the sale stores exactly the quote shown. Nothing is paid here; the customer pays
 * from the invoice's link by the method they choose.
 */
export function SellDialog({
  customer,
  category,
  sold,
  onClose,
  onSold,
  onDone,
}: {
  customer: CustomerData;
  /** The tab to open on (`all`: every kind); null = closed. The seller can change it. */
  category: SellStart | null;
  /** The payment just made (`?sold=`): the dialog shows its handoff instead of the form. */
  sold: number | null;
  onClose: () => void;
  /** The sale was made: the page keeps its id (`?sold=`), so a reload shows the handoff again. */
  onSold: (payment: number) => void;
  /** «بستن» on the handoff. */
  onDone: () => void;
}) {
  const { t } = useTranslation('sales');
  const named = useDisplayName();
  const s = useSalesFormat();
  const f = useFormat();
  const client = useQueryClient();
  const catalogue = useQuery({ ...productsQuery, enabled: category !== null });
  const { data } = catalogue;
  const sell = useSell(customer.id);
  const [tab, setTab] = useState<SellStart>(category ?? 'all');
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const [slot, setSlot] = useState('');
  // The agreed total: null and not `edited` = the standard price (nothing sent).
  const [agreed, setAgreed] = useState<number | null>(null);
  const [edited, setEdited] = useState(false);
  const [basketReset, setBasketReset] = useState(false);
  const [refused, setRefused] = useState(false);
  // The server said only a sales manager sells for free (an older quote said otherwise).
  const [managerOnly, setManagerOnly] = useState(false);
  const [credit, setCredit] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>('online');
  const [account, setAccount] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [made, setMade] = useState<MadeSale | null>(null);

  const products = data?.products ?? [];
  // Card transfers go to an account the seller picks (the first, the default, until they do).
  const accounts = data?.accounts ?? [];
  const wallet = accounts.find((item) => String(item.id) === account) ?? accounts[0];
  const chosen = products.filter((product) => picked.has(product.id));
  const consultation = chosen.find((product) => product.category === 'consultation');
  const slots = useQuery({
    ...productSlotsQuery(consultation?.id ?? 0),
    enabled: consultation !== undefined,
  });
  const availableSlots = slots.data ?? consultation?.slots ?? [];
  const validSlot = availableSlots.some((option) => String(option.id) === slot);

  const settledAgreed = useDebouncedValue(agreed, AGREED_DELAY_MS);
  const blank = edited && agreed === null;
  const ids = chosen.map((product) => product.id);
  const input: QuoteInput | null =
    ids.length === 0 || blank
      ? null
      : {
          products: ids,
          use_credit: credit,
          ...(edited && settledAgreed !== null ? { agreed_amount: settledAgreed } : {}),
        };
  const quote = useQuery({
    ...quoteQuery(customer.id, input ?? { products: [], use_credit: false }),
    enabled: input !== null,
    placeholderData: keepPreviousData,
  });
  const price = input ? quote.data : undefined;
  // What is shown is the answer for what is typed now, not an older basket or amount.
  const current =
    price !== undefined &&
    !quote.isPlaceholderData &&
    !quote.isFetching &&
    (!edited || settledAgreed === agreed);

  const belowMinimum = price?.reason === 'below_minimum';
  // A free sale (agreed 0) is a sales manager's: the server refuses anyone else's (403 `agreed_zero`).
  const needsManager = (current && price.reason === 'needs_manager') || managerOnly;
  const noAccounts = data !== undefined && accounts.length === 0;
  const free = current && price.payable === 0;
  const chosenMethod: PaymentMethod = belowMinimum ? 'receipt' : noAccounts ? 'online' : method;

  const toggle = (id: number) => {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else {
      if (
        products.find((product) => product.id === id)?.category === 'consultation' &&
        consultation
      )
        next.delete(consultation.id);
      next.add(id);
    }
    if (products.find((product) => product.id === id)?.category === 'consultation') setSlot('');
    setPicked(next);
    // An amount agreed for another basket never carries over to this one.
    if (edited) {
      setEdited(false);
      setAgreed(null);
      setBasketReset(true);
    }
    setRefused(false);
    setManagerOnly(false);
  };

  const typeAgreed = (value: number | null) => {
    setEdited(true);
    setAgreed(value);
    setBasketReset(false);
    setRefused(false);
    setManagerOnly(false);
  };

  const backToStandard = () => {
    setEdited(false);
    setAgreed(null);
    setRefused(false);
    setManagerOnly(false);
  };

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setChecked(true);
    if (chosen.length === 0 || (consultation && !validSlot) || !current || needsManager) return;
    sell.mutate(
      {
        products: ids,
        ...(consultation && slot ? { slot: Number(slot) } : {}),
        ...(edited ? { agreed_amount: price.agreed } : {}),
        use_credit: credit,
        expected: { agreed: price.agreed, credit: price.credit, payable: price.payable },
        method: chosenMethod,
        ...(chosenMethod === 'receipt' && wallet ? { wallet: wallet.id } : {}),
      },
      {
        onError: (error) => {
          const code = codeOf(error);
          // Finance turned the picked account off meanwhile: say so and offer the accounts left.
          if (code === 'account_closed') {
            toast.error(t('sell.accountClosed'));
            void client.invalidateQueries({ queryKey: productsQuery.queryKey });
            return;
          }
          if (code === 'in_progress') {
            toast.error(t('sell.inProgress'));
            return;
          }
          if (code === 'no_wallet') {
            toast.error(t('sell.noWallet'));
            return;
          }
          if (code === 'agreed_zero') {
            setManagerOnly(true);
            return;
          }
          // The wallet credit changed since the quote: price it again before a new try.
          if (code === 'credit_changed' || code === 'quote_changed') {
            toast.error(t(code === 'credit_changed' ? 'sell.creditChanged' : 'sell.quoteChanged'));
            void quote.refetch();
            return;
          }
          if (
            error instanceof ApiError &&
            error.status === 400 &&
            (error.body as Record<string, unknown> | null)?.agreed_amount
          ) {
            setRefused(true);
            return;
          }
          toast.error(t('error'));
        },
        onSuccess: (result) => {
          setMade({ result, agreed: price.agreed, standard: price.standard });
          onSold(result.payment);
        },
      },
    );
  };

  const shownAgreed = edited ? agreed : (price?.standard ?? null);
  const difference = current && edited ? price.agreed - price.standard : 0;
  const agreedError = blank
    ? t('sell.agreedRequired')
    : refused
      ? t(belowMinimum ? 'sell.belowMinimum' : 'sell.agreedInvalid')
      : undefined;
  const agreedHint =
    difference !== 0
      ? [
          t(difference < 0 ? 'sell.less' : 'sell.more', { amount: s.toman(Math.abs(difference)) }),
          // At 0 there is nothing for the credit to come off.
          customer.credit > 0 && (price?.agreed ?? 0) > 0 && t('sell.creditAfter'),
        ]
          .filter(Boolean)
          .join(' ')
      : t('sell.agreedHint');

  if (sold !== null)
    return (
      <Dialog
        open
        onClose={onDone}
        title={t('sell.done.title')}
        closeLabel={t('close')}
        footer={<Button onClick={onDone}>{t('close')}</Button>}
      >
        <SaleHandoff customer={customer} id={sold} made={made} />
      </Dialog>
    );

  return (
    <Dialog
      open={category !== null}
      onClose={onClose}
      title={t('sell.title', { name: named(customer.name) })}
      subtitle={t('sell.subtitle')}
      closeLabel={t('close')}
      footer={
        <>
          <Button
            type="submit"
            form="sell-form"
            disabled={sell.isPending || (chosen.length > 0 && (!current || needsManager))}
          >
            {free && !needsManager ? t('sell.submitFree') : t('sell.submit')}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t('cancel')}
          </Button>
        </>
      }
    >
      <form id="sell-form" noValidate onSubmit={submit} className="flex flex-col gap-5">
        <FilterTabs
          label={t('sell.category')}
          value={tab}
          onChange={setTab}
          options={(['all', ...CATEGORIES] as const).map((value) => ({
            value,
            label: t(`sell.categoryOption.${value}`),
          }))}
        />
        {catalogue.isError ? (
          <Notice tone="error">
            {t('error')}{' '}
            <Button variant="outline" onClick={() => void catalogue.refetch()}>
              {t('sell.retry')}
            </Button>
          </Notice>
        ) : !data ? (
          <SkeletonRows rows={3} />
        ) : (
          (tab === 'all' ? CATEGORIES : [tab]).map((kind) => {
            const rows = products.filter((product) => product.category === kind);
            // «همه» names each kind; one kind's tab already does.
            if (tab === 'all' && rows.length === 0) return null;
            return (
              <fieldset key={kind} className="m-0 flex flex-col gap-2 border-0 p-0">
                <legend
                  className={tab === 'all' ? 'mb-1 text-sm font-semibold text-text-2' : 'sr-only'}
                >
                  {t(`sell.categoryOption.${kind}`)}
                </legend>
                {rows.map((product) => (
                  <label
                    key={product.id}
                    className="flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 shadow-[inset_0_0_0_1px_var(--line-2)] has-checked:bg-tint has-checked:shadow-[inset_0_0_0_1.5px_var(--primary)] has-focus-visible:outline-2 has-focus-visible:outline-focus"
                  >
                    <input
                      type="checkbox"
                      checked={picked.has(product.id)}
                      onChange={() => toggle(product.id)}
                      className="size-[18px] flex-none accent-primary"
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-[15px] font-semibold">{product.title}</span>
                      <span className="text-[13px] text-text-2">{product.detail}</span>
                    </span>
                    <span className="flex-none text-sm font-bold tabular-nums">
                      {product.price === 0 ? t('purchases.free') : s.toman(product.price)}
                    </span>
                  </label>
                ))}
              </fieldset>
            );
          })
        )}
        {checked && chosen.length === 0 && <Notice tone="error">{t('sell.nothingPicked')}</Notice>}

        {consultation &&
          (slots.isError ? (
            <Notice tone="error">
              {t('error')}{' '}
              <Button variant="outline" onClick={() => void slots.refetch()}>
                {t('sell.retry')}
              </Button>
            </Notice>
          ) : slots.isPending && availableSlots.length === 0 ? (
            <SkeletonRows rows={2} />
          ) : availableSlots.length > 0 ? (
            <SlotPicker
              key={consultation.id}
              product={{ ...consultation, slots: availableSlots }}
              value={validSlot ? slot : ''}
              onChange={setSlot}
              error={checked && !validSlot}
            />
          ) : (
            <Notice tone="warn">{t('sell.noSlots')}</Notice>
          ))}

        {chosen.length > 0 && (
          <div className="flex flex-col gap-3.5 rounded-[20px] bg-canvas p-4 lg:p-[18px]">
            {basketReset && <Notice tone="warn">{t('sell.basketChanged')}</Notice>}
            {edited && price && price.standard !== price.agreed && (
              <div className="flex items-baseline justify-between gap-3 text-sm text-text-2">
                <span>{t('sell.standard')}</span>
                <span className="tabular-nums">{s.toman(price.standard)}</span>
              </div>
            )}
            <AmountField
              id="sell-agreed"
              label={t('sell.agreed')}
              labelAside={
                edited && (
                  <button
                    type="button"
                    onClick={backToStandard}
                    className="min-h-11 rounded-[10px] px-2 text-sm font-semibold text-primary-text"
                  >
                    {t('sell.backToStandard')}
                  </button>
                )
              }
              value={shownAgreed}
              onChange={typeAgreed}
              error={agreedError}
              hint={agreedError ? undefined : agreedHint}
            />
            {customer.credit > 0 && (
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={credit}
                  onChange={(event) => setCredit(event.target.checked)}
                  className="size-[18px] flex-none accent-primary"
                />
                <span className="flex-1">
                  {t('sell.credit', { amount: s.toman(customer.credit) })}
                </span>
                {credit && current && price.credit > 0 && (
                  <span dir="ltr" className="font-semibold text-good tabular-nums">
                    −{f.number(price.credit)}
                  </span>
                )}
              </label>
            )}
            <div
              aria-live="polite"
              className="flex items-baseline justify-between gap-3 pt-3 shadow-[inset_0_1px_0_var(--hair)]"
            >
              <span className="font-bold">{t('sell.payable')}</span>
              {current ? (
                <span className="font-display text-section font-extrabold tabular-nums">
                  {s.toman(price.payable)}
                </span>
              ) : blank ? (
                <span className="text-text-2">{t('due.none')}</span>
              ) : (
                <Bone className="h-3.5 w-28" />
              )}
            </div>
            {needsManager ? (
              <Notice tone="warn">{t('sell.needsManager')}</Notice>
            ) : (
              free && <Notice tone="warn">{t('sell.nothingToPay')}</Notice>
            )}
            {quote.isError && !quote.isFetching && (
              <div className="flex flex-wrap items-center gap-3">
                <Notice tone="error">{t('sell.quoteError')}</Notice>
                <Button variant="outline" onClick={() => void quote.refetch()}>
                  {t('sell.quoteRetry')}
                </Button>
              </div>
            )}
          </div>
        )}

        {!free && (
          <ChoiceGroup
            legend={t('sell.method')}
            look="tiles"
            value={chosenMethod}
            onChange={setMethod}
            options={METHODS.map((value) => ({
              value,
              label: t(`sell.methodOption.${value}`),
              hint:
                value === 'online' && belowMinimum
                  ? t('sell.belowMinimum')
                  : value === 'receipt' && noAccounts
                    ? t('sell.noAccountsShort')
                    : t(`sell.methodHint.${value}`),
              disabled: value === 'online' ? belowMinimum : noAccounts,
            }))}
          />
        )}
        {!free && noAccounts && <Notice tone="warn">{t('sell.noAccounts')}</Notice>}
        {!free && chosenMethod === 'receipt' && wallet && (
          <>
            <ChoiceGroup
              legend={t('sell.account')}
              hint={t('sell.accountHint')}
              look="cards"
              value={String(wallet.id)}
              onChange={setAccount}
              options={accounts.map((item) => ({
                value: String(item.id),
                label: item.name,
                hint: t('sell.accountTail', { bank: item.bank, tail: f.digits(item.tail) }),
              }))}
            />
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold text-text-2">{t('sell.preview')}</span>
              <SaleCard
                account={wallet}
                amount={
                  current
                    ? t('sell.previewAmount', { amount: s.toman(price.payable) })
                    : t('sell.previewNoItem')
                }
              />
            </div>
          </>
        )}
      </form>
    </Dialog>
  );
}

/**
 * The consultation's time as a chip (the chosen time, or «انتخاب زمان») that opens its free times
 * in a window over the sale, like every other calendar pick; a pick closes it, closing keeps the old.
 */
function SlotPicker({
  product,
  value,
  onChange,
  error,
}: {
  product: Product;
  value: string;
  onChange: (slot: string) => void;
  error: boolean;
}) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const [open, setOpen] = useState(false);
  const chosen = product.slots.find((item) => String(item.id) === value);
  const label = t('sell.slot', { product: product.title });
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-semibold">{label}</span>
      <span className="flex">
        <PickChip on={chosen !== undefined} onClick={() => setOpen(true)}>
          <Icon name="calendar" size={16} />
          {chosen
            ? `${f.weekday(chosen.starts_at)} · ${f.time(chosen.starts_at)}`
            : t('sell.pickSlot')}
        </PickChip>
      </span>
      {error && <Notice tone="error">{t('sell.slotRequired')}</Notice>}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        size="wide"
        title={label}
        closeLabel={t('close')}
      >
        {open && (
          <SlotSchedule
            product={product}
            value={value}
            onChange={(slot) => {
              onChange(slot);
              if (slot) setOpen(false);
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

/**
 * The consultation's free times on the schedule, in its "picking a time" shape: in the sell
 * window it is narrow, so a day strip and the day's times, each with its consultant.
 */
function SlotSchedule({
  product,
  value,
  onChange,
}: {
  product: Product;
  /** The chosen slot's id, '' before a choice. */
  value: string;
  onChange: (slot: string) => void;
}) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const cal = useCalendar();
  const startDay = weekStart(cal.kind);
  const [now] = useState(() => new Date());
  const thisWeek = weekOf(now, startDay);
  const starts = product.slots.map((item) => new Date(item.starts_at)).sort((a, b) => +a - +b);
  const first = starts[0] ? weekOf(starts[0], startDay) : thisWeek;
  const last = starts.at(-1);
  const lastWeek = last ? weekOf(last, startDay) : thisWeek;
  const [week, setWeek] = useState(first < thisWeek ? thisWeek : first);
  const chosen = product.slots.find((item) => String(item.id) === value);
  const nextFree = starts.find((start) => start >= addDays(week, 7));

  return (
    <div className="flex flex-col gap-2">
      <WeekCalendar
        label={t('sell.slot', { product: product.title })}
        week={week}
        onWeekChange={setWeek}
        firstWeek={thisWeek < first ? thisWeek : first}
        lastWeek={lastWeek}
        times={product.slots.map((item) => ({
          id: String(item.id),
          at: item.starts_at,
          note: item.consultant,
          left: 1,
          capacity: 1,
        }))}
        minutes={SESSION_MINUTES}
        color="var(--cal-0)"
        value={value || null}
        onChange={(id) => onChange(id ?? '')}
        now={now}
        details={
          chosen && (
            <p className="m-0 flex items-center gap-2 rounded-2xl bg-surface px-4 py-3 text-sm font-semibold shadow-toast">
              <Icon name="check" size={16} className="text-good" />
              {chosen.consultant
                ? t('sell.slotOption', {
                    when: `${f.weekday(chosen.starts_at)} · ${f.time(chosen.starts_at)}`,
                    consultant: chosen.consultant,
                  })
                : `${f.weekday(chosen.starts_at)} · ${f.time(chosen.starts_at)}`}
            </p>
          )
        }
        empty={
          <div className="flex flex-col items-center gap-3 rounded-2xl bg-surface px-6 py-5 text-center shadow-[0_12px_32px_rgb(27_16_32/0.12)]">
            <span className="text-sm font-semibold">{t('sell.slotEmpty')}</span>
            {nextFree && (
              <Button variant="outline" onClick={() => setWeek(weekOf(nextFree, startDay))}>
                {t('sell.slotNextFree')}
              </Button>
            )}
          </div>
        }
      />
    </div>
  );
}
