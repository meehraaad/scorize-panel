import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { SellerBar } from '@/components/invoice/SellerBar';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { ChoiceGroup } from '@/components/ui/Choices';
import { CopyButton } from '@/components/ui/CopyButton';
import { FileDrop, PickedFile } from '@/components/ui/Files';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { ApiError } from '@/lib/api/client';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { checkFile, extensionOf, type FileProblem } from '@/lib/files';
import { TOMAN, useFormat } from '@/lib/i18n/useFormat';
import { useSearchParams } from '@/lib/router/searchParams';
import { toast } from '@/lib/toast';
import {
  MAX_RECEIPT_BYTES,
  RECEIPT_TYPES,
  instalmentCashQuery,
  type CustomerInstalment,
  type PaymentsData,
} from '../api';
import {
  useInstalmentCash,
  useInstalmentInvoice,
  useInstalmentReceipt,
  useInstalmentShortcut,
  usePaymentAction,
} from '../api/paymentsMutations';
import { inFlight, useSalesFormat } from '../format';
import { useCustomerId } from '../useCustomerId';
import { RichChoices } from './RichChoices';

const RULE = { types: RECEIPT_TYPES, maxBytes: MAX_RECEIPT_BYTES };

type Shown = CustomerInstalment['state'] | 'review';
const TONE: Record<Shown, ChipTone> = {
  paid: 'good',
  overdue: 'danger',
  due: 'warn',
  waiting: 'neutral',
  review: 'warn',
};

type Method = 'online' | 'transfer' | 'cash';
const METHODS: readonly Method[] = ['online', 'transfer', 'cash'];

/**
 * The instalments of the customer's contract, each paid one of three ways (canvas «قرارداد و اقساط»):
 * the online invoice's link texted or copied, a card transfer to an account the seller picks (its
 * receipt recorded here, or an exact amount the bank's SMS pays by itself where the account allows
 * it), or cash handed to a cash box whose holder confirms it. Cash the customer declared in their
 * panel stays cash: the seller only picks the box.
 */
export function CustomerInstalments({ data }: { data: PaymentsData }) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const s = useSalesFormat();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState<number | null>(null);
  const rows = data.instalments;
  // «Record the prepayment» on the contract card: open the prepayment here and bring it in view.
  const prepayment = rows.find((row) => row.number === 0 && payable(row));
  const asked = params.get('pay') === 'prepayment';
  const [answered, setAnswered] = useState(false);
  if (asked !== answered) {
    setAnswered(asked);
    if (asked && prepayment) setOpen(prepayment.id);
  }
  useEffect(() => {
    if (!asked) return;
    if (prepayment)
      document
        .getElementById(`instalment-${String(prepayment.id)}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setParams(
      (current) => {
        current.delete('pay');
        return current;
      },
      { replace: true },
    );
  }, [asked, prepayment, setParams]);
  if (rows.length === 0) return null;

  const currencies = new Set(rows.map((row) => row.currency));
  const one = currencies.size === 1 && rows.every((row) => row.amount !== null);
  const sum = (pick: (row: CustomerInstalment) => boolean) =>
    rows.filter(pick).reduce((total, row) => total + (row.amount ?? 0), 0);
  const currency = rows[0]?.currency ?? TOMAN;
  const totals = [
    { key: 'paid', rows: (row: CustomerInstalment) => row.state === 'paid', tone: 'text-good' },
    {
      key: 'pending',
      rows: (row: CustomerInstalment) => row.state !== 'paid' && row.review,
      tone: 'text-info',
    },
    { key: 'left', rows: (row: CustomerInstalment) => payable(row), tone: '' },
  ] as const;

  return (
    <Card aria-labelledby="instalments-title">
      <div className="flex flex-col gap-4 px-5 pt-5 pb-4 lg:px-8 lg:pt-7">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-1">
            <h2 id="instalments-title" className="m-0 font-display text-xl font-bold">
              {t('payments.instalments.title')}
            </h2>
            <p className="m-0 text-sm leading-7 text-text-2">
              {t(
                data.confirms_receipts
                  ? 'payments.instalments.subtitlePaid'
                  : 'payments.instalments.subtitleReview',
              )}
            </p>
          </div>
          <dl className="m-0 flex gap-6">
            {totals.map((total) => (
              <div key={total.key} className="flex flex-col gap-0.5">
                <dt className="text-xs text-text-2">
                  {t(`payments.instalments.totals.${total.key}`)}
                </dt>
                <dd className={`m-0 text-lg font-extrabold tabular-nums ${total.tone}`}>
                  {one
                    ? s.exact(sum(total.rows), currency)
                    : f.number(rows.filter(total.rows).length)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div
          aria-hidden="true"
          className="grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${String(rows.length)}, minmax(0, 1fr))` }}
        >
          {rows.map((row) => (
            <span key={row.id} className={`h-2 rounded-full ${BAR[shownOf(row)]}`} />
          ))}
        </div>
      </div>
      <ul className="m-0 list-none p-0 pb-2">
        {rows.map((item) => (
          <InstalmentRow
            key={item.id}
            item={item}
            data={data}
            open={open === item.id}
            onToggle={() => setOpen((current) => (current === item.id ? null : item.id))}
            onDone={() => setOpen(null)}
          />
        ))}
      </ul>
    </Card>
  );
}

const payable = (item: CustomerInstalment) => item.state !== 'paid' && !item.review;
const shownOf = (item: CustomerInstalment): Shown => (item.review ? 'review' : item.state);
const BAR: Record<Shown, string> = {
  paid: 'bg-good',
  review: 'bg-info',
  overdue: 'bg-danger',
  due: 'bg-warn',
  waiting: 'bg-track',
};

function InstalmentRow({
  item,
  data,
  open,
  onToggle,
  onDone,
}: {
  item: CustomerInstalment;
  data: PaymentsData;
  open: boolean;
  onToggle: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const s = useSalesFormat();
  const shown = shownOf(item);
  const canPay = payable(item);
  const panel = `instalment-pay-${String(item.id)}`;
  const declared = item.payment?.cash;

  const content = (
    <>
      <span
        aria-hidden="true"
        className={`flex size-10 flex-none items-center justify-center rounded-[13px] text-[15px] font-extrabold ${
          shown === 'paid' ? 'bg-good-tint text-good' : 'bg-tint text-primary-text'
        }`}
      >
        {shown === 'paid' ? <Icon name="check" size={18} /> : f.number(item.number)}
      </span>
      <span className="flex min-w-0 flex-[1_1_200px] flex-col gap-1">
        <span className="text-base font-bold">{item.title}</span>
        <span className="text-sm text-text-2">
          {item.due
            ? t('payments.instalments.due', { date: f.date(item.due) })
            : (item.condition ?? '')}
        </span>
      </span>
      {canPay && declared && (
        <Chip tone="neutral" small>
          {t('payments.instalments.declaredChip')}
        </Chip>
      )}
      <span className="text-base font-extrabold tabular-nums">
        {item.amount === null ? (item.amount_text ?? '') : s.exact(item.amount, item.currency)}
      </span>
      <Chip tone={TONE[shown]} small>
        {shown === 'review' ? t('payments.instalments.review') : t(`instalment.state.${shown}`)}
      </Chip>
    </>
  );

  return (
    <li id={`instalment-${String(item.id)}`} className="shadow-[inset_0_1px_0_var(--hair)]">
      {canPay ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panel}
          aria-label={t(open ? 'payments.instalments.closeFor' : 'payments.instalments.payFor', {
            title: item.title,
          })}
          onClick={onToggle}
          className="flex w-full flex-wrap items-center gap-x-5 gap-y-2 bg-transparent px-5 py-4 text-start text-text hover:bg-row-highlight focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus lg:px-8"
        >
          {content}
          <span
            aria-hidden="true"
            className={`text-text-2 transition-transform ${open ? 'rotate-180' : ''}`}
          >
            <Icon name="chevronDown" size={18} />
          </span>
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4 lg:px-8">
          {content}
        </div>
      )}
      {canPay && open && (
        <div id={panel} className="px-5 pb-5 lg:px-8">
          <PayPanel item={item} data={data} onDone={onDone} />
        </div>
      )}
    </li>
  );
}

const METHOD_ICON = { online: 'arrowUpRight', transfer: 'card', cash: 'cash' } as const;

/** The three ways to pay one instalment; only cash when the customer declared it. */
function PayPanel({
  item,
  data,
  onDone,
}: {
  item: CustomerInstalment;
  data: PaymentsData;
  onDone: () => void;
}) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const s = useSalesFormat();
  const declared = item.payment?.cash ?? null;
  const [method, setMethod] = useState<Method>(
    declared ? 'cash' : item.payment?.transfer ? 'transfer' : 'online',
  );

  return (
    <div className="flex flex-col gap-4 rounded-[22px] bg-canvas p-4 lg:p-5">
      {declared && (
        <Notice tone="warn">
          {t('payments.instalments.declared', {
            amount: s.exact(declared.amount, declared.currency),
            date: f.date(declared.at),
          })}
        </Notice>
      )}
      <RichChoices<Method>
        legend={t('payments.instalments.methodFor', { title: item.title })}
        hideLegend
        value={method}
        onChange={setMethod}
        options={METHODS.map((value) => ({
          value,
          icon: METHOD_ICON[value],
          label: t(`payments.instalments.method.${value}`),
          hint: t(`payments.instalments.methodHint.${value}`),
          disabled: declared !== null && value !== 'cash',
        }))}
      />
      {method === 'online' &&
        (item.payment || item.state !== 'waiting' ? (
          <InvoiceLink item={item} />
        ) : (
          <p className="m-0 text-sm leading-7 text-text-2">{t('payments.instalments.notDue')}</p>
        ))}
      {method === 'transfer' && (
        <TransferPanel
          instalment={item}
          wallets={item.amount === null ? [] : data.wallets}
          confirms={data.confirms_receipts}
          onDone={onDone}
        />
      )}
      {method === 'cash' && <CashPanel instalment={item} onDone={onDone} />}
    </div>
  );
}

/**
 * A card transfer: the account it goes to, then its receipt, or (`ON_SERVER.instalmentShortcut`,
 * an account whose bank SMS are read) an exact amount for the customer to transfer.
 */
function TransferPanel({
  instalment,
  wallets,
  confirms,
  onDone,
}: {
  instalment: CustomerInstalment;
  wallets: PaymentsData['wallets'];
  confirms: boolean;
  onDone: () => void;
}) {
  const { t } = useTranslation('sales');
  const [wallet, setWallet] = useState<string | null>(
    String(instalment.payment?.transfer?.wallet ?? wallets[0]?.id ?? '') || null,
  );
  const [receipt, setReceipt] = useState(false);
  const chosen = wallets.find((row) => String(row.id) === wallet);
  const shortcut =
    ON_SERVER.instalmentShortcut && Boolean(chosen?.shortcut) && instalment.amount !== null;

  return (
    <div className="flex flex-col gap-4">
      {wallets.length > 0 && (
        <ChoiceGroup
          legend={t('payments.instalments.wallet')}
          look="cards"
          value={wallet}
          onChange={(value) => {
            setWallet(value);
            setReceipt(false);
          }}
          options={wallets.map((row) => ({
            value: String(row.id),
            label: row.name,
            hint:
              row.bank && row.tail
                ? t('payments.instalments.walletHint', { bank: row.bank, tail: row.tail })
                : row.bank,
            extra:
              ON_SERVER.instalmentShortcut && row.shortcut ? (
                <span className="mt-1 self-start">
                  <Chip tone="primary" small>
                    {t('payments.instalments.shortcut.badge')}
                  </Chip>
                </span>
              ) : undefined,
          }))}
        />
      )}
      {shortcut && chosen && !receipt ? (
        <ShortcutPanel
          instalment={instalment}
          wallet={chosen.id}
          onReceipt={() => setReceipt(true)}
        />
      ) : (
        <ReceiptForm
          instalment={instalment}
          wallet={chosen ? chosen.id : null}
          confirms={confirms}
          onClose={onDone}
        />
      )}
    </div>
  );
}

/**
 * The exact amount for one transfer (`instalments/<id>/transfer/`): the instalment's amount plus a
 * tail no other open transfer has, so the bank's SMS of that amount pays this instalment. Its SMS
 * are matched for two days; another amount still needs its receipt.
 */
function ShortcutPanel({
  instalment,
  wallet,
  onReceipt,
}: {
  instalment: CustomerInstalment;
  wallet: number;
  onReceipt: () => void;
}) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const s = useSalesFormat();
  const make = useInstalmentShortcut();
  const current = instalment.payment?.transfer;
  const transfer = current && current.wallet === wallet ? current : null;
  // When the panel opened: a watch that ends while it is open still shows its amount.
  const [now] = useState(Date.now);
  const watching = transfer !== null && new Date(transfer.until).getTime() > now;

  const create = () =>
    make.mutate(
      { instalment: instalment.id, wallet },
      {
        onSuccess: () => toast.success(t('payments.instalments.shortcut.made')),
        onError: () => toast.error(t('error')),
      },
    );

  if (!transfer || !watching)
    return (
      <div className="flex flex-col gap-3 rounded-2xl bg-row-highlight px-4 py-4">
        <span className="text-[15px] leading-7">
          {t(
            transfer
              ? 'payments.instalments.shortcut.ended'
              : 'payments.instalments.shortcut.about',
          )}
        </span>
        <div className="flex flex-wrap gap-2">
          <Button disabled={make.isPending} onClick={create}>
            {t('payments.instalments.shortcut.make')}
          </Button>
          <Button variant="quiet" onClick={onReceipt}>
            {t('payments.instalments.shortcut.receipt')}
          </Button>
        </div>
      </div>
    );

  const exact = s.exact(transfer.amount, instalment.currency);
  return (
    <div
      role="group"
      aria-label={t('payments.instalments.shortcut.title')}
      className="flex flex-col gap-3 rounded-2xl bg-tint px-4 py-4"
    >
      <span className="text-sm font-semibold text-text-2">
        {t('payments.instalments.shortcut.title')}
      </span>
      <span className="flex flex-wrap items-center gap-2">
        <span className="font-display text-[28px] leading-tight font-bold tabular-nums">
          {exact}
        </span>
        <CopyButton
          text={String(transfer.amount)}
          label={t('payments.instalments.shortcut.copy')}
        />
      </span>
      <span className="text-sm leading-7 text-text-2">
        {t('payments.instalments.shortcut.tail', { tail: f.number(transfer.tail) })}
      </span>
      <span className="inline-flex items-center gap-2 text-sm leading-7">
        <Icon name="clock" size={16} />
        {t('payments.instalments.shortcut.watching', { date: f.dateTime(transfer.until) })}
      </span>
      <Button variant="quiet" className="self-start" onClick={onReceipt}>
        {t('payments.instalments.shortcut.receipt')}
      </Button>
    </div>
  );
}

const CASH_CONFLICTS = ['paid', 'in_review', 'box', 'currency', 'no_wallet'] as const;
type CashConflict = (typeof CASH_CONFLICTS)[number];
const isCashConflict = (code: string | undefined): code is CashConflict =>
  CASH_CONFLICTS.some((known) => known === code);

/**
 * Cash handed to a cash box (lang `instalments/<id>/cash/`): its holder gets a task and confirms it,
 * and only then is the instalment paid; a box the seller holds is confirmed at once.
 */
function CashPanel({ instalment, onDone }: { instalment: CustomerInstalment; onDone: () => void }) {
  const { t } = useTranslation('sales');
  const boxes = useQuery(instalmentCashQuery(instalment.id));
  const hand = useInstalmentCash();
  const [box, setBox] = useState<string | null>(null);
  const rows = boxes.data ?? [];
  const picked = rows.find((row) => String(row.id) === box) ?? rows[0];

  if (boxes.isPending)
    return <p className="m-0 text-sm text-text-2">{t('payments.instalments.cash.loading')}</p>;
  if (boxes.isError) return <Notice tone="error">{t('error')}</Notice>;
  if (rows.length === 0) return <Notice tone="warn">{t('payments.instalments.cash.none')}</Notice>;

  const submit = () => {
    if (!picked) return;
    hand.mutate(
      { instalment: instalment.id, box: picked.id },
      {
        onSuccess: (answer) => {
          toast.success(
            answer.status === 'paid'
              ? t('payments.instalments.cash.paid')
              : t('payments.instalments.cash.review', { holder: picked.holder }),
          );
          onDone();
        },
        onError: (error) => {
          const code =
            error instanceof ApiError && error.status === 409
              ? (error.body as { code?: string } | null)?.code
              : undefined;
          toast.error(
            isCashConflict(code) ? t(`payments.instalments.cash.conflict.${code}`) : t('error'),
          );
        },
      },
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <ChoiceGroup
        legend={t('payments.instalments.cash.box')}
        look="cards"
        value={picked ? String(picked.id) : null}
        onChange={setBox}
        options={rows.map((row) => ({
          value: String(row.id),
          label: row.name,
          hint: row.mine
            ? t('payments.instalments.cash.mine')
            : t('payments.instalments.cash.holder', { holder: row.holder }),
        }))}
      />
      {picked && (
        <p className="m-0 text-sm leading-7 text-text-2">
          {picked.mine
            ? t('payments.instalments.cash.mineNote')
            : t('payments.instalments.cash.holderNote', { holder: picked.holder })}
        </p>
      )}
      <Button
        className="self-start"
        disabled={hand.isPending || !picked}
        aria-label={t('payments.instalments.cash.submitFor', { title: instalment.title })}
        onClick={submit}
      >
        {t('payments.instalments.cash.submit')}
      </Button>
    </div>
  );
}

/**
 * The instalment's invoice for the customer (canvas "Finance phase 2", Contract: the seller's
 * view): made by the system when it falls due (the prepayment with the approval, texted then when
 * in toman), then texted by the seller (toman) or its link copied (another currency: the SMS says
 * toman). Making it opens the invoice in the money tab's invoice panel, with its link and SMS state.
 * Sending again is the invoice's own SMS (one click, one SMS: refused while the last is on its way).
 */
function InvoiceLink({ item }: { item: CustomerInstalment }) {
  const { t } = useTranslation('sales');
  const s = useSalesFormat();
  const customer = useCustomerId();
  const make = useInstalmentInvoice(customer);
  const resend = usePaymentAction(customer);
  const [, setParams] = useSearchParams();
  const { payment } = item;
  const sms = payment ? payment.sms : item.currency === TOMAN;
  const show = (id: number) =>
    setParams(
      (current) => {
        current.set('payment', String(id));
        current.set('focus', '1');
        return current;
      },
      { replace: true },
    );
  const create = () =>
    make.mutate(item.id, {
      onSuccess: ({ sent, payment: made }) => {
        toast.success(t(sent ? 'payments.instalments.sentDone' : 'payments.instalments.madeDone'));
        show(made.id);
      },
      onError: () => toast.error(t('error')),
    });
  const sendAgain = (id: number) =>
    resend.mutate(
      { payment: id, action: { kind: 'factor' } },
      {
        onSuccess: () => toast.success(t('payments.instalments.sentDone')),
        onError: (error) => toast.error(t(inFlight(error) ? 'payments.invoice.inFlight' : 'error')),
      },
    );

  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-row-highlight px-4 py-3">
      <span className="text-small">
        {payment ? t('payments.instalments.made') : t('payments.instalments.notMade')}
      </span>
      {payment ? (
        <SellerBar
          sent={s.invoiceSms(payment.factor)}
          opened={payment.factor?.opened ? t('payments.invoice.opened') : null}
          notSent={t('payments.invoice.notSent')}
          linkOnly={t('payments.invoice.linkOnly')}
          send={
            sms
              ? {
                  label: t('payments.instalments.sendFor', { title: item.title }),
                  pending: resend.isPending || s.smsInFlight(payment.factor),
                  onSend: () => sendAgain(payment.id),
                }
              : undefined
          }
          link={
            payment.link
              ? {
                  url: payment.link,
                  label: t('payments.instalments.copyFor', { title: item.title }),
                }
              : undefined
          }
        />
      ) : (
        <Button
          variant="outline"
          className="self-start"
          disabled={make.isPending}
          aria-label={t(sms ? 'payments.instalments.sendFor' : 'payments.instalments.makeFor', {
            title: item.title,
          })}
          onClick={create}
        >
          {t(sms ? 'payments.instalments.send' : 'payments.instalments.make')}
        </Button>
      )}
    </div>
  );
}

function ReceiptForm({
  instalment,
  wallet,
  confirms,
  onClose,
}: {
  instalment: CustomerInstalment;
  /** The account it went to; null: the server's default. */
  wallet: number | null;
  confirms: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const upload = useInstalmentReceipt();
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<{ problem: FileProblem; size: number } | null>(null);
  const [pickFirst, setPickFirst] = useState(false);
  const inputId = `instalment-receipt-${String(instalment.id)}`;
  const errorId = `${inputId}-error`;

  const choose = (picked: File | undefined) => {
    setPickFirst(false);
    if (!picked) return;
    const found = checkFile(picked, RULE);
    setProblem(found ? { problem: found, size: picked.size } : null);
    setFile(found ? null : picked);
  };

  const send = (picked: File) =>
    upload.mutate(
      {
        instalment: instalment.id,
        file: picked,
        wallet,
        messages: {
          done: t(confirms ? 'payments.instalments.donePaid' : 'payments.instalments.doneReview'),
          failed: t('payments.instalments.failed'),
          retry: () => send(picked),
        },
      },
      { onSuccess: onClose },
    );

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!file) {
      setPickFirst(true);
      return;
    }
    send(file);
  };

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-label={t('payments.instalments.formLabel', { title: instalment.title })}
      className="flex flex-col gap-3 rounded-2xl bg-surface p-4"
    >
      <div className="flex flex-col gap-0.5">
        <label htmlFor={inputId} className="text-[15px] font-semibold">
          {t('payments.instalments.file')}
        </label>
        <span className="text-sm leading-7 text-text-2">
          {t('payments.instalments.hint', { size: f.fileSize(MAX_RECEIPT_BYTES) })}
        </span>
      </div>
      {file ? (
        <PickedFile
          ext={extensionOf(file.name)}
          name={file.name}
          meta={f.fileSize(file.size)}
          removeLabel={t('payments.instalments.remove')}
          disabled={upload.isPending}
          onRemove={() => setFile(null)}
        />
      ) : (
        <FileDrop
          id={inputId}
          accept={RECEIPT_TYPES}
          disabled={upload.isPending}
          errorId={problem ? errorId : null}
          chooseLabel={t('payments.instalments.choose')}
          hint={t('payments.instalments.dropHint')}
          touchHint={t('payments.instalments.dropHintTouch')}
          onFile={choose}
          compact
        />
      )}
      {problem && (
        <p id={errorId} className="m-0 text-sm leading-6 text-danger">
          {problem.problem === 'tooBig'
            ? t('payments.instalments.tooBig', {
                size: f.fileSize(problem.size),
                max: f.fileSize(MAX_RECEIPT_BYTES),
              })
            : t('payments.instalments.badType')}
        </p>
      )}
      {pickFirst && <Notice tone="error">{t('payments.instalments.pickFirst')}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={upload.isPending}>
          {upload.isPending ? t('payments.instalments.sending') : t('payments.instalments.submit')}
        </Button>
        <Button variant="outline" disabled={upload.isPending} onClick={onClose}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
}
