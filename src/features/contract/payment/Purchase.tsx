import { useQuery } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Card } from '@/components/ui/Card';
import { segment } from '@/components/ui/Choices';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { PageHeader } from '@/components/ui/PageHeader';
import { TextField } from '@/components/ui/TextField';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { canTransfer, cashPricesQuery, type DiscountResult, type PaymentData } from '../api';
import { useApplyCode, useCardTransfer, useStartOnlinePayment, useUseCredit } from '../mutations';
import { ReceiptForm } from '../components/ReceiptForm';
import { agreedOf, itemPrice, useItemNote, useMinutesLeft, useMoney } from './money';
import { CardTransfer } from './CardTransfer';
import { CashForm } from './CashForm';
import { Collapsible, Dock, ItemRows, Row } from './parts';

export type PayMethod = 'online' | 'receipt' | 'cash';

type Stage = 'buy' | 'card' | 'receipt' | 'vpn';
const METHODS = ['online', 'card', 'cash'] as const;
type Method = (typeof METHODS)[number];
const METHOD_ICON = { online: 'shield', card: 'card', cash: 'cash' } as const;
/** Above this many tomans card transfer is called a bank deposit («واریز پول»). */
const DEPOSIT_FROM = 20_000_000;

/**
 * The purchase screen (canvas "Invoice redesign", before payment): the final amount on a luxe card
 * with what was saved, the gift credit and the wallet switch; the items, code and breakdown fold
 * away; then the way to pay, a quiet choice above the one main button. Online goes to the bank (it
 * opens only from Iran, A6); card transfer shows the amount with its own last digits, and the bank's
 * SMS pays it by itself (`CardTransfer`); a receipt stays for accounts that can't do that. A
 * contract instalment can also be paid in cash to its seller, who then accepts it (`CashForm`); a foreign one
 * comes priced in tomans at today's rate (`exchange`), so the bank and card transfer take it.
 */
export function Purchase({
  payment,
  toman,
  initial,
  openReceipt,
}: {
  payment: PaymentData;
  toman: boolean;
  initial: PayMethod;
  openReceipt: boolean;
}) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const money = useMoney(payment.currency);
  const ownMoney = useMoney(payment.exchange?.currency ?? null);
  const noteOf = useItemNote();
  const left = useMinutesLeft(payment);
  const start = useStartOnlinePayment();
  const transfer = useCardTransfer();
  const online = toman && payment.online_allowed;
  const autoCard = toman && canTransfer(payment);
  const canCard = autoCard || payment.receipt_allowed;
  const [stage, setStage] = useState<Stage>(
    payment.transfer_extra > 0 ? 'card' : openReceipt && canCard && !autoCard ? 'receipt' : 'buy',
  );
  const open = { online, card: canCard, cash: payment.cash_allowed };
  const methods = METHODS.filter((value) => open[value]);
  const [method, setMethod] = useState<Method>(
    initial === 'cash' && open.cash ? 'cash' : initial === 'receipt' && canCard ? 'card' : 'online',
  );
  const shown: Method | null = open[method] ? method : (methods[0] ?? null);
  const [vpnTarget, setVpnTarget] = useState<string | null>(null);
  // Cash is priced in the currency it is handed over in: the contract's own by default, or any other
  // at today's rate (lang `cash/`); every other way pays the invoice's own amount.
  const cashPrices = useQuery({ ...cashPricesQuery(payment.id), enabled: payment.cash_allowed });
  const [cashCurrency, setCashCurrency] = useState<string | null>(null);
  const own = payment.exchange ?? { amount: payment.amount, currency: payment.currency };
  const cashCurrencies = [...new Set((cashPrices.data ?? []).map((row) => row.currency))];
  const currentCash =
    cashCurrency && cashCurrencies.includes(cashCurrency)
      ? cashCurrency
      : (cashCurrencies[0] ?? own.currency);
  const cashPrice = cashPrices.data?.find((row) => row.currency === currentCash) ?? own;
  const price =
    shown === 'cash' ? cashPrice : { amount: payment.amount, currency: payment.currency };
  // A big amount goes by bank deposit (پایا/ساتنا), past what a card transfer takes in a day.
  const cardWord = toman && payment.amount > DEPOSIT_FROM ? 'deposit' : 'card';
  const [down, setDown] = useState(false);
  // Stays "redirecting" after success: the browser is leaving for the bank.
  const leaving = start.isPending || (start.isSuccess && stage === 'buy');
  const busy = leaving || transfer.isPending;

  const pay = () => {
    setDown(false);
    start.mutate(payment.id, {
      onSuccess: ({ redirect_url, outside_iran }) => {
        if (outside_iran) {
          setVpnTarget(redirect_url);
          setStage('vpn');
        } else window.location.assign(redirect_url);
      },
      onError: (error) => {
        if (error instanceof ApiError && error.status === 503) setDown(true);
        else if (
          error instanceof ApiError &&
          (error.body as { code?: string } | null)?.code === 'below_minimum'
        ) {
          toast.error(t('payment.choose.belowMinimum'));
          if (canCard) {
            setMethod('card');
            if (!autoCard) setStage('receipt');
          }
        } else toast.error(t('payment.onlineError'));
      },
    });
  };
  // Card transfer with its own amount where the account allows it, else the receipt form.
  const toCard = () => {
    if (!autoCard) {
      setStage('receipt');
      return;
    }
    transfer.mutate(
      { id: payment.id, start: true },
      {
        onSuccess: () => setStage('card'),
        onError: () => {
          toast.error(t('payment.transfer.error'));
          if (payment.receipt_allowed) setStage('receipt');
        },
      },
    );
  };
  const back = () => {
    if (payment.transfer_extra === 0) {
      setStage('buy');
      return;
    }
    transfer.mutate(
      { id: payment.id, start: false },
      {
        onSuccess: () => setStage('buy'),
        onError: () => toast.error(t('payment.transfer.backError')),
      },
    );
  };

  if (stage === 'vpn' && vpnTarget)
    return (
      <OutsideIran
        payment={payment}
        target={vpnTarget}
        onReceipt={() => {
          start.reset();
          setMethod('card');
          setStage('buy');
          toCard();
        }}
        onBack={() => {
          start.reset();
          setStage('buy');
        }}
      />
    );
  if (stage === 'card' && payment.transfer_extra > 0)
    return (
      <CardTransfer
        payment={payment}
        backing={transfer.isPending}
        onBack={back}
        onReceipt={() => setStage('receipt')}
      />
    );

  const choose = (value: Method) => {
    setMethod(value);
    if (stage === 'receipt') setStage('buy');
  };
  // One screen for every way to pay: the choice stays on top, and what each way needs comes under it.
  const picker = methods.length > 1 && (
    <fieldset
      className={`m-0 grid gap-1 rounded-[14px] border-0 bg-track p-1 ${methods.length > 2 ? 'grid-cols-3' : 'grid-cols-2'}`}
    >
      <legend className="sr-only">{t('payment.buy.method')}</legend>
      {methods.map((value) => (
        <label key={value} className={`relative ${segment} gap-1.5`}>
          <input
            type="radio"
            name="payment-method"
            value={value}
            checked={shown === value}
            disabled={busy}
            onChange={() => choose(value)}
            className="sr-only"
          />
          <Icon name={METHOD_ICON[value]} size={16} />
          {t(`payment.buy.${value === 'card' ? cardWord : value}`)}
        </label>
      ))}
    </fieldset>
  );
  const inReceipt = stage === 'receipt' || (shown === 'card' && !autoCard);

  const several = payment.items.length > 1;
  const subtotal =
    agreedOf(payment)?.total ?? payment.items.reduce((sum, item) => sum + itemPrice(item), 0);
  const [first] = payment.items;

  return (
    <>
      <PageHeader
        title={t('payment.buy.title')}
        subtitle={
          payment.seller ? t('payment.buy.fromSeller', { name: payment.seller }) : undefined
        }
        actions={
          left !== null && (
            <span className="inline-flex items-center gap-1 text-small whitespace-nowrap text-warn">
              <Icon name="clock" size={15} />
              {left > 120 && payment.expires_at
                ? t('payment.open.until', { date: f.dateTime(payment.expires_at) })
                : t('payment.buy.minutesLeft', { minutes: f.number(left) })}
            </span>
          )
        }
      />
      {shown === 'cash' ? null : payment.exchange ? (
        <Notice tone="info">
          {payment.exchange.rate
            ? t('payment.buy.exchanged', {
                amount: ownMoney(payment.exchange.amount),
                one: ownMoney(1),
                rate: money(payment.exchange.rate),
              })
            : t('payment.buy.exchangedNoRate', {
                amount: ownMoney(payment.exchange.amount),
              })}
        </Notice>
      ) : (
        !toman && <Notice tone="info">{t('payment.buy.foreign')}</Notice>
      )}

      <PriceCard payment={payment} price={price} />

      <Collapsible
        title={t('payment.buy.details')}
        summary={
          several
            ? f.list(payment.items.map((item) => item.label))
            : first && [first.label, noteOf(first)].filter(Boolean).join(' · ')
        }
        amount={money(subtotal)}
      >
        <ItemRows payment={payment} />
        {payment.editable && (
          <Link
            to="/services"
            className="flex min-h-12 items-center gap-2 px-5 text-sm font-semibold text-primary-text shadow-[inset_0_1px_0_var(--hair)] lg:px-[26px]"
          >
            <Icon name="plus" size={16} />
            {t('payment.cart.more')}
          </Link>
        )}
        {payment.editable && <CodeRow payment={payment} />}
        <Breakdown payment={payment} />
      </Collapsible>

      {shown === null ? (
        <Notice tone="warn">{t('payment.choose.none')}</Notice>
      ) : inReceipt || shown === 'cash' ? (
        <>
          {picker && <Card className="p-3 lg:p-4">{picker}</Card>}
          {inReceipt ? (
            <ReceiptForm payment={payment} onOnline={!picker && online ? back : undefined} />
          ) : (
            <CashForm
              payment={payment}
              prices={cashPrices}
              currency={currentCash}
              onCurrency={setCashCurrency}
            />
          )}
        </>
      ) : (
        <>
          {down && (
            <Notice tone="error">
              <span className="flex flex-col gap-1">
                <span>{t('payment.buy.bankDown')}</span>
                <span className="text-text-2">{t('payment.buy.notCharged')}</span>
              </span>
            </Notice>
          )}
          <Dock>
            <Card className="flex flex-col gap-3 p-3 lg:p-4">
              {picker}
              <Button
                size="lg"
                shape="rounded"
                disabled={busy}
                onClick={shown === 'card' ? toCard : pay}
              >
                {leaving
                  ? t('payment.redirecting')
                  : shown === 'card'
                    ? t(cardWord === 'deposit' ? 'payment.buy.toDeposit' : 'payment.buy.toCard')
                    : down
                      ? t('payment.buy.retry')
                      : t('payment.buy.pay', { amount: money(payment.amount) })}
              </Button>
              <span className="text-center text-small text-text-2">
                {leaving
                  ? t('payment.buy.dontClose')
                  : shown === 'card'
                    ? t('payment.buy.cardNote')
                    : t('payment.gateway')}
              </span>
            </Card>
          </Dock>
        </>
      )}
    </>
  );
}

/**
 * The final amount on the luxe card: the list price struck through, what was saved, the credit
 * this purchase gives back and the wallet switch.
 */
function PriceCard({
  payment,
  price,
}: {
  payment: PaymentData;
  /** What is paid the way picked: the invoice's amount, or cash in the currency it is handed over in. */
  price: { amount: number; currency: string | null };
}) {
  const { t } = useTranslation('contract');
  const money = useMoney(payment.currency);
  const priceMoney = useMoney(price.currency);
  const saved = payment.admin_discount + (payment.code?.discount ?? 0);
  const balance = (payment.wallet ?? 0) + payment.credit_used;

  return (
    <section
      aria-labelledby="payment-final"
      className="flex flex-col gap-4 rounded-[24px] p-6 text-on-hero shadow-luxe bg-luxe-soft lg:rounded-[32px] lg:p-8"
    >
      <span id="payment-final" className="text-small text-on-hero-2">
        {t('payment.buy.final')}
      </span>
      <span className="flex flex-col gap-1">
        {!agreedOf(payment) && payment.original > payment.amount && (
          <s className="text-small text-on-hero-2 tabular-nums">{money(payment.original)}</s>
        )}
        <b className="text-display tabular-nums">{priceMoney(price.amount)}</b>
      </span>
      {(saved > 0 || payment.reward > 0) && (
        <span className="flex flex-wrap gap-2">
          {saved > 0 && (
            <span className="inline-flex min-h-8 items-center rounded-full bg-hero-raised px-3 text-small font-semibold text-luxe-gold-light">
              {t('payment.buy.savedLine', { amount: money(saved) })}
            </span>
          )}
          {payment.reward > 0 && (
            <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-hero-raised px-3 text-small">
              <Icon name="star" size={15} className="text-luxe-gold-light" />
              {t('payment.buy.gift', { amount: money(payment.reward) })}
            </span>
          )}
        </span>
      )}
      {payment.editable && balance > 0 && <CreditToggle payment={payment} balance={balance} />}
    </section>
  );
}

/** The wallet credit switch, on the luxe card: what it takes off, or the balance when off. */
function CreditToggle({ payment, balance }: { payment: PaymentData; balance: number }) {
  const { t } = useTranslation('contract');
  const money = useMoney(payment.currency);
  const credit = useUseCredit();
  const on = payment.use_credit;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={credit.isPending}
      onClick={() =>
        credit.mutate(
          { id: payment.id, use: !on },
          { onError: () => toast.error(t('payment.wallet.error')) },
        )
      }
      className="flex min-h-12 items-center gap-3 rounded-2xl bg-hero-raised px-4 py-2.5 text-start disabled:opacity-60"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body font-semibold">{t('payment.wallet.label')}</span>
        <span className="text-small text-on-hero-2">
          {on
            ? t('payment.wallet.using', {
                used: money(payment.credit_used),
                balance: money(balance),
              })
            : t('payment.wallet.balance', { balance: money(balance) })}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={`flex h-6 w-10 flex-none items-center rounded-full p-0.5 transition-colors ${on ? 'justify-end bg-primary' : 'bg-hero-line'}`}
      >
        <span className="size-5 rounded-full bg-on-hero" />
      </span>
    </button>
  );
}

/** Where the amount comes from: list price, discounts, tax, credit, the bank's minimum. */
function Breakdown({ payment }: { payment: PaymentData }) {
  const { t } = useTranslation('contract');
  const money = useMoney(payment.currency);
  const agreed = agreedOf(payment);
  if (agreed)
    return (
      <dl className="m-0">
        <Row>
          <dt className="text-text-2">{t('payment.choose.invoiceTotal')}</dt>
          <dd className="m-0 tabular-nums">{money(agreed.total)}</dd>
        </Row>
        {payment.credit_used > 0 && (
          <Row>
            <dt className="text-text-2">{t('payment.choose.yourCredit')}</dt>
            <dd className="m-0 text-good tabular-nums">−{money(payment.credit_used)}</dd>
          </Row>
        )}
      </dl>
    );
  const lines: [string, string, boolean][] = [
    [t('payment.buy.original'), money(payment.original), false],
  ];
  if (payment.admin_discount > 0)
    lines.push([t('payment.buy.adminDiscount'), `−${money(payment.admin_discount)}`, true]);
  if (payment.code && payment.code.discount > 0)
    lines.push([
      t('payment.buy.codeLine', { code: payment.code.code }),
      `−${money(payment.code.discount)}`,
      true,
    ]);
  if (payment.tax > 0) lines.push([t('payment.buy.tax'), `+${money(payment.tax)}`, false]);
  if (payment.credit_used > 0)
    lines.push([t('payment.credit'), `−${money(payment.credit_used)}`, true]);
  if (payment.adjustment > 0)
    lines.push([t('payment.buy.minimum'), `+${money(payment.adjustment)}`, false]);
  else if (payment.adjustment < 0)
    lines.push([t('payment.buy.sellerPrice'), `−${money(-payment.adjustment)}`, true]);

  return (
    <dl className="m-0">
      {lines.map(([label, value, cut]) => (
        <Row key={label}>
          <dt className="text-text-2">{label}</dt>
          <dd className={`m-0 tabular-nums ${cut ? 'text-good' : ''}`}>{value}</dd>
        </Row>
      ))}
    </dl>
  );
}

/** The discount code: applied (with remove) or a field to add one, and why one didn't apply (A7). */
function CodeRow({ payment }: { payment: PaymentData }) {
  const { t } = useTranslation('contract');
  const apply = useApplyCode();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [result, setResult] = useState<Exclude<DiscountResult, 'ok'> | null>(null);

  const send = (code: string) =>
    apply.mutate(
      { id: payment.id, code },
      {
        onSuccess: ({ result: answer }) => {
          if (answer === 'ok') {
            setResult(null);
            setOpen(false);
            setValue('');
            toast.success(t(code ? 'payment.code.applied' : 'payment.code.removed'));
          } else setResult(answer);
        },
        onError: () => toast.error(t('payment.code.error')),
      },
    );
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (value.trim()) send(value.trim());
  };

  if (payment.code)
    return (
      <Row>
        <span className="text-text-2">{t('payment.code.label')}</span>
        <span className="inline-flex min-h-8 items-center gap-1 rounded-full bg-good-tint ps-2.5 text-xs font-bold text-good">
          <span dir="ltr">{payment.code.code}</span>
          <button
            type="button"
            disabled={apply.isPending}
            aria-label={t('payment.code.remove')}
            onClick={() => send('')}
            className="flex size-11 items-center justify-center rounded-full"
          >
            <Icon name="close" size={14} />
          </button>
        </span>
      </Row>
    );

  if (!open)
    return (
      <Row>
        <span className="text-text-2">{t('payment.code.label')}</span>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-11 font-semibold text-primary-text"
        >
          {t('payment.code.add')}
        </button>
      </Row>
    );

  return (
    <form
      noValidate
      onSubmit={submit}
      className="flex flex-col gap-2 px-5 py-3 shadow-[inset_0_1px_0_var(--hair)] lg:px-[26px]"
    >
      <span className="text-sm text-text-2">{t('payment.code.label')}</span>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <TextField
            id="payment-code"
            label={t('payment.code.label')}
            hideLabel
            value={value}
            dir="ltr"
            autoComplete="off"
            autoCapitalize="characters"
            autoFocus
            error={result ? t(`payment.code.result.${result}`) : undefined}
            hint={result ? undefined : t('payment.code.hint')}
            onChange={(event) => {
              setValue(event.target.value);
              setResult(null);
            }}
          />
        </div>
        <Button
          type="submit"
          variant="outline"
          className="h-12"
          disabled={apply.isPending || !value.trim()}
        >
          {apply.isPending ? t('payment.code.checking') : t('payment.code.apply')}
        </Button>
      </div>
    </form>
  );
}

/** The bank opens only from Iran: turn off the VPN, then go (A6); abroad, card transfer. */
function OutsideIran({
  payment,
  target,
  onReceipt,
  onBack,
}: {
  payment: PaymentData;
  target: string;
  onReceipt: () => void;
  onBack: () => void;
}) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const money = useMoney(payment.currency);
  const steps = [t('payment.vpn.step1'), t('payment.vpn.step2'), t('payment.vpn.step3')];

  return (
    <>
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-11 items-center gap-1.5 self-start text-[13px] text-text-2"
      >
        <Icon name="chevronStart" size={16} />
        {t('payment.vpn.back')}
      </button>
      <Card className="flex flex-col gap-4 p-5 lg:p-[26px]">
        <span
          aria-hidden="true"
          className="flex size-14 items-center justify-center rounded-full bg-warn-tint text-warn"
        >
          <Icon name="shield" size={26} />
        </span>
        <h1 className="m-0 text-xl font-bold">{t('payment.vpn.title')}</h1>
        <p className="m-0 text-sm leading-7 text-text-2">{t('payment.vpn.text')}</p>
        <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
          {steps.map((step, index) => (
            <li key={step} className="flex items-center gap-2.5 text-sm">
              <span className="flex size-7 flex-none items-center justify-center rounded-full bg-tint font-bold text-primary-text">
                {f.number(index + 1)}
              </span>
              {step}
            </li>
          ))}
        </ol>
        <div className="flex items-center justify-between text-sm">
          <span className="text-text-2">{t('payment.amount')}</span>
          <b className="tabular-nums">{money(payment.amount)}</b>
        </div>
        <a href={target} className={buttonClass('primary', '', 'lg', 'rounded')}>
          {t('payment.vpn.go')}
        </a>
        <Button variant="outline" onClick={onReceipt}>
          {t('payment.vpn.abroad')}
        </Button>
        <p className="m-0 text-[13px] text-text-2">{t('payment.vpn.anyCard')}</p>
      </Card>
    </>
  );
}
