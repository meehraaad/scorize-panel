import { useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { useSearchParams } from '@/lib/router/searchParams';
import { buttonClass } from '@/components/ui/buttonStyles';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { InstalmentList } from '@/components/invoice/InstalmentList';
import { SectionCard } from '@/components/ui/SectionCard';
import { TOMAN, useFormat } from '@/lib/i18n/useFormat';
import { canTransfer, paymentQuery, type InvoiceContract, type PaymentData } from './api';
import { currentRow, useInstalmentViews } from './components/instalmentViews';
import { Purchase, type PayMethod } from './payment/Purchase';
import { Checking, Declined, Expired, Failed, InReview, Result } from './payment/Outcomes';

/**
 * One invoice, from buying to what comes next (canvas "Scorize Payment States"): an instalment, a
 * services purchase, a booked session, a campaign or a seller's invoice. Unpaid: the purchase
 * screen (A1). Then the result with what is left to do (B1), or why it didn't go through (B4, B5),
 * and card transfer's review (C1–C3). `?method=online|receipt` picks the method shown first.
 */
export default function PaymentPage() {
  const id = Number(useParams().id);

  if (!Number.isInteger(id) || id <= 0) return <Missing />;
  return <Payment id={id} key={id} />;
}

function Payment({ id }: { id: number }) {
  const { data } = useSuspenseQuery(paymentQuery(id));

  if (!data) return <Missing />;
  // A seller checking their customer's invoice: the read-only preview the customer's link shows.
  if ('preview' in data) return <Navigate to={`/pay/${data.preview}`} replace />;
  return (
    // No panel menus here (`data-workspace-fullscreen` hides the header, the bottom tabs and the
    // tasks dock): paying is one task, closed by its ×. Phones: it rises like a sheet.
    <div
      data-workspace-fullscreen
      className="mx-auto flex w-full max-w-[760px] flex-col gap-4 [--panel-bottom:env(safe-area-inset-bottom)] [--panel-top:4rem] max-lg:animate-sheet-up lg:gap-[18px]"
    >
      <CloseBar fallback={backOf(data)} />
      <State payment={data} />
      {data.contract && <ContractInstalments payment={data} contract={data.contract} />}
    </div>
  );
}

/** The ×: back where the person came from, or (opened from a link) the payment's own list. */
function CloseBar({ fallback }: { fallback: string }) {
  const { t } = useTranslation('contract');
  const navigate = useNavigate();
  const { key } = useLocation();
  // `default`: the panel opened on this page (a link from an SMS); there is nothing to go back to.
  const close = () => void (key === 'default' ? navigate(fallback) : navigate(-1));
  return (
    <div className="sticky top-0 z-30 -mx-4 flex h-16 items-center justify-end bg-canvas/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-[10px] lg:mx-0 lg:px-0">
      <button
        type="button"
        onClick={close}
        aria-label={t('payment.close')}
        className="inline-flex size-11 items-center justify-center rounded-full bg-surface text-text shadow-[0_1px_2px_rgb(36_22_31/0.08)]"
      >
        <Icon name="close" />
      </button>
    </div>
  );
}

function State({ payment }: { payment: PaymentData }) {
  const [params] = useSearchParams();
  // The bank takes only toman (H25); other currencies are paid by card transfer (A4).
  const toman = !payment.currency || payment.currency === TOMAN;
  switch (payment.status) {
    case 'unpaid':
      return (
        <Purchase
          payment={payment}
          toman={toman}
          initial={firstMethod(payment, toman, params.get('method'))}
          openReceipt={params.get('method') === 'receipt'}
        />
      );
    case 'declined':
      return <Declined payment={payment} toman={toman} />;
    case 'review':
      return <InReview payment={payment} />;
    case 'paid':
      return <Result payment={payment} />;
    case 'failed':
      return <Failed payment={payment} />;
    case 'expired':
      return <Expired payment={payment} />;
    case 'checking':
      return <Checking payment={payment} />;
  }
}

/**
 * The method shown first: the one asked for in the link (`?method=`, kept through the login), else
 * cash for a contract instalment, else the seller's choice, else online when the bank can take it. Only an open one is ever picked.
 */
function firstMethod(payment: PaymentData, toman: boolean, asked: string | null): PayMethod {
  const open = (method: string | null): method is PayMethod =>
    method === 'online'
      ? toman && payment.online_allowed
      : method === 'cash'
        ? payment.cash_allowed
        : method === 'receipt' && (payment.receipt_allowed || (toman && canTransfer(payment)));
  if (open(asked)) return asked;
  // A contract instalment starts on cash (owner, 2026-12-12); the others stay a tap away.
  if (open('cash')) return 'cash';
  if (open(payment.preferred_method)) return payment.preferred_method;
  return open('online') ? 'online' : 'receipt';
}

/**
 * An instalment's invoice shows its whole contract under it (canvas "Finance phase 2", Contract):
 * this one highlighted, the others paid, due on their own invoice, or not yet.
 */
function ContractInstalments({
  payment,
  contract,
}: {
  payment: PaymentData;
  contract: InvoiceContract;
}) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const views = useInstalmentViews(contract.instalments, payment.id);
  return (
    <SectionCard
      id="invoice-instalments"
      title={t('installments.onInvoice')}
      subtitle={t('installments.onInvoiceSub', {
        paid: f.number(contract.paid_count),
        count: f.number(contract.count),
      })}
    >
      <InstalmentList
        items={views}
        current={currentRow(contract.instalments, payment.id)}
        label={t('installments.listLabel')}
      />
      {contract.steps && <ContractSteps steps={contract.steps} />}
    </SectionCard>
  );
}

/** The contract's own state under its instalments: agreed online, signed in person. Information only. */
function ContractSteps({ steps }: { steps: { agreed: boolean; signed: boolean } }) {
  const { t } = useTranslation('contract');
  const rows = [
    ['agree', steps.agreed],
    ['sign', steps.signed],
  ] as const;
  return (
    <div className="flex flex-col gap-2 border-t border-line-2 pt-3">
      <b className="text-body">{t('installments.contractState')}</b>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {rows.map(([key, done]) => (
          <li key={key} className="flex items-center gap-2.5 text-small">
            <span
              aria-hidden="true"
              className={`flex size-6 flex-none items-center justify-center rounded-full ${done ? 'bg-good-tint text-good' : 'bg-neutral-tint text-text-2'}`}
            >
              <Icon name={done ? 'check' : 'clock'} size={14} />
            </span>
            <span>{t(`installments.contractStep.${key}.${done ? 'done' : 'todo'}`)}</span>
          </li>
        ))}
      </ul>
      <p className="m-0 text-small leading-6 text-text-2">{t('installments.contractNote')}</p>
    </div>
  );
}

/** An instalment goes back to the contract; anything else to the open payments. */
const backOf = (payment: PaymentData) => (payment.installment === null ? '/payments' : '/contract');

function Missing() {
  const { t } = useTranslation('contract');
  return (
    <PageStack>
      <PageHeader title={t('payment.title')} />
      <EmptyState
        variant="card"
        title={t('payment.missing.title')}
        action={
          <span className="flex flex-wrap justify-center gap-2.5">
            <Link to="/payments" className={buttonClass('primary')}>
              {t('payment.missing.open')}
            </Link>
            {/* The text may have gone to another account of theirs (the invoice's owner). */}
            <Link to="/account" className={buttonClass('outline')}>
              {t('payment.missing.otherAccount')}
            </Link>
          </span>
        }
      >
        {t('payment.missing.text')}
      </EmptyState>
    </PageStack>
  );
}
