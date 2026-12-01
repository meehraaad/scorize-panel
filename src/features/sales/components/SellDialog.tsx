import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { PickChip } from '@/components/tasks/CalendarSlots';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { ApiError } from '@/lib/api/client';
import { FilterTabs } from '@/components/ui/Filters';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { WeekCalendar } from '@/components/ui/WeekCalendar';
import { addDays, weekOf, weekStart } from '@/lib/calendar';
import { useCalendar } from '@/lib/i18n/useCalendar';
import { useFormat } from '@/lib/i18n/useFormat';
import { useDisplayName } from '@/lib/i18n/useDisplayName';
import {
  productsQuery,
  useQuote,
  useSell,
  type CustomerData,
  type PaymentMethod,
  type Product,
  type ProductCategory,
  type SaleQuote,
} from '../api';
import { useSalesFormat } from '../format';
import { customerPath } from '../paths';
import { toast } from '@/lib/toast';

const CATEGORIES = ['consultation', 'writing', 'package', 'event'] as const;
/** The dialog's first tab: every product, by kind. */
export type SellStart = ProductCategory | 'all';
/** Products don't say a session's length yet: blocks are drawn an hour long. */
const SESSION_MINUTES = 60;

const METHODS = ['online', 'receipt'] as const satisfies readonly PaymentMethod[];

/**
 * Sell a product from the customer page, in the customer's name: no more opening the site in a
 * popup and filling the cart for them (static/finance/sell.js). Canvas "فروش محصول".
 */
export function SellDialog({
  customer,
  category,
  onClose,
}: {
  customer: CustomerData;
  /** The tab to open on (`all`: every kind); null = closed. The seller can change it. */
  category: SellStart | null;
  onClose: () => void;
}) {
  const { t } = useTranslation('sales');
  const named = useDisplayName();
  const s = useSalesFormat();
  const f = useFormat();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { data } = useQuery({ ...productsQuery, enabled: category !== null });
  const quote = useQuote(customer.id);
  const sell = useSell(customer.id);
  const [tab, setTab] = useState<SellStart>(category ?? 'all');
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const [slot, setSlot] = useState('');
  const [code, setCode] = useState('');
  const [applied, setApplied] = useState<SaleQuote | null>(null);
  const [credit, setCredit] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>('online');
  const [account, setAccount] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  const products = data?.products ?? [];
  // Card transfers go to an account the seller picks (the first, the default, until they do).
  const accounts = data?.accounts ?? [];
  const wallet = accounts.find((item) => String(item.id) === account) ?? accounts[0];
  const chosen = products.filter((product) => picked.has(product.id));
  const subtotal = chosen.reduce((sum, product) => sum + product.price, 0);
  const consultation = chosen.find((product) => product.slots.length > 0);
  const total = Math.max(
    0,
    (applied?.total ?? subtotal) - (credit ? Math.min(customer.credit, subtotal) : 0),
  );

  const toggle = (id: number) => {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPicked(next);
    // The code was checked against the old cart.
    setApplied(null);
  };

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setChecked(true);
    if (chosen.length === 0 || (consultation && !slot)) return;
    sell.mutate(
      {
        products: chosen.map((product) => product.id),
        ...(consultation && slot ? { slot: Number(slot) } : {}),
        ...(applied && !applied.discount_error && code.trim()
          ? { discount_code: code.trim() }
          : {}),
        use_credit: credit,
        method,
        ...(method === 'receipt' && wallet ? { wallet: wallet.id } : {}),
      },
      {
        onError: (error) => {
          // Finance turned the picked account off meanwhile: say so and offer the accounts left.
          if (
            error instanceof ApiError &&
            (error.body as { code?: unknown } | null)?.code === 'account_closed'
          ) {
            toast.error(t('sell.accountClosed'));
            void client.invalidateQueries({ queryKey: productsQuery.queryKey });
            return;
          }
          toast.error(t('error'));
        },
        onSuccess: ({ payment }) => {
          onClose();
          void navigate(`${customerPath(customer.id)}/money?payment=${String(payment)}`);
        },
      },
    );
  };

  return (
    <Dialog
      open={category !== null}
      onClose={onClose}
      title={t('sell.title', { name: named(customer.name) })}
      subtitle={t('sell.subtitle')}
      closeLabel={t('close')}
      footer={
        <>
          <Button type="submit" form="sell-form" disabled={sell.isPending}>
            {method === 'online' ? t('sell.submitOnline') : t('sell.submitReceipt')}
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
        {!data ? (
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

        {consultation && (
          <SlotPicker
            key={consultation.id}
            product={consultation}
            value={slot}
            onChange={setSlot}
            error={checked && !slot}
          />
        )}

        <div className="flex flex-col gap-3 rounded-2xl bg-canvas p-4">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <TextField
                label={t('sell.code')}
                dir="ltr"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  setApplied(null);
                }}
                error={
                  applied?.discount_error
                    ? t(`sell.codeError.${applied.discount_error}`)
                    : undefined
                }
              />
            </div>
            <Button
              variant="outline"
              className="mb-0.5"
              disabled={!code.trim() || chosen.length === 0 || quote.isPending}
              onClick={() =>
                quote.mutate(
                  {
                    products: chosen.map((product) => product.id),
                    discount_code: code.trim(),
                    use_credit: false,
                  },
                  { onSuccess: setApplied },
                )
              }
            >
              {t('sell.apply')}
            </Button>
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm has-disabled:text-text-2">
            <input
              type="checkbox"
              checked={credit}
              disabled={customer.credit === 0}
              onChange={(event) => setCredit(event.target.checked)}
              className="size-[18px] accent-primary"
            />
            {t('sell.credit', { amount: s.toman(customer.credit) })}
          </label>
          {applied && !applied.discount_error && applied.discount > 0 && (
            <span className="flex items-center gap-2 text-sm text-good">
              <Icon name="check" size={16} />
              {t('sell.discount', { amount: s.toman(applied.discount) })}
            </span>
          )}
          <div className="flex items-baseline justify-between gap-3 pt-2 text-[15px] font-bold shadow-[inset_0_1px_0_var(--hair)]">
            <span>{t('sell.total')}</span>
            <span className="tabular-nums">{chosen.length ? s.toman(total) : t('due.none')}</span>
          </div>
        </div>

        <ChoiceGroup
          legend={t('sell.method')}
          look="tiles"
          value={method}
          onChange={setMethod}
          options={METHODS.map((value) => ({
            value,
            label: t(`sell.methodOption.${value}`),
            hint: t(`sell.methodHint.${value}`),
          }))}
        />
        {method === 'receipt' && wallet && (
          <>
            <ChoiceGroup
              legend={t('sell.account')}
              hint={t('sell.accountHint')}
              look="cards"
              value={String(wallet.id)}
              onChange={setAccount}
              options={accounts.map((item) => ({
                value: String(item.id),
                label: item.title,
                hint: t('sell.accountTail', { bank: item.bank, tail: f.digits(item.tail) }),
              }))}
            />
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold text-text-2">{t('sell.preview')}</span>
              <div className="flex flex-col gap-3 rounded-2xl bg-hero p-5 text-on-hero">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-semibold">{wallet.bank || wallet.title}</span>
                  <span className="opacity-80">{t('sell.previewCard')}</span>
                </div>
                <span
                  dir="ltr"
                  className="text-end text-xl font-bold tracking-[0.12em] tabular-nums"
                >
                  •••• {f.digits(wallet.tail)}
                </span>
                <span className="text-sm opacity-85">
                  {chosen.length
                    ? t('sell.previewAmount', { amount: s.toman(total) })
                    : t('sell.previewNoItem')}
                </span>
              </div>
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
