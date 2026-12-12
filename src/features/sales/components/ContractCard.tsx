import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { Notice } from '@/components/ui/Notice';
import { Icon } from '@/components/ui/Icon';
import { StepBar } from '@/components/ui/Progress';
import { SectionCard } from '@/components/ui/SectionCard';
import { useFormat } from '@/lib/i18n/useFormat';
import { agreedBy } from '@/lib/agreement/api';
import { handoffQuery, offerQuery, type HandoffContract, type OfferStatus } from '../api';
import { agreementQuery } from '../api/agreement';
import { useSalesFormat } from '../format';
import { customerPath } from '../paths';
import { SellerSigning } from './SellerSigning';

/** `shared`: submitted to the manager and sent to the customer at once (`sent_at` set). */
type CardState = OfferStatus['state'] | 'shared' | 'approved';
type Step = 'made' | 'customer' | 'manager' | 'returned' | 'resend' | 'sign' | 'case';
/** What an approved contract still waits for, each on its own (they don't wait for each other). */
type Left = 'review' | 'scan' | 'pay' | 'case';
type Act = 'continue' | 'edit' | 'fix' | 'print' | 'scan' | 'preview';

const TONE: Record<CardState, ChipTone> = {
  saved: 'neutral',
  sent: 'info',
  submitted: 'warn',
  shared: 'warn',
  returned: 'danger',
  approved: 'good',
};

/** The contract's way from this state: its steps and which one it is on. */
const WAY: Record<CardState, { steps: Step[]; current: number }> = {
  saved: { steps: ['made', 'manager', 'sign'], current: 0 },
  sent: { steps: ['made', 'customer', 'manager', 'sign'], current: 1 },
  submitted: { steps: ['made', 'manager', 'sign'], current: 1 },
  shared: { steps: ['made', 'customer', 'manager', 'sign'], current: 2 },
  returned: { steps: ['made', 'returned', 'resend', 'sign'], current: 1 },
  approved: { steps: ['made', 'manager', 'sign', 'case'], current: 2 },
};

/** Each thing an approved contract waits for, done or not, with what it is waiting on. */
function leftOf(contract: HandoffContract, customerAgreed: boolean | null) {
  const paid = contract.prepayment === null || contract.prepayment.status === 'paid';
  return [
    // null: the desk is not read yet (or the customer agreed before the desk existed).
    { key: 'review' as Left, done: customerAgreed !== false, detail: null },
    { key: 'scan' as Left, done: contract.scans.length > 0, detail: null },
    {
      key: 'pay' as Left,
      done: paid,
      detail: contract.prepayment && !paid ? contract.prepayment.status : null,
    },
    { key: 'case' as Left, done: contract.state === 'active', detail: null },
  ];
}

/**
 * The customer's contract on their page (S71, canvas "قرارداد تازه · وضعیت روی صفحه‌ی مشتری"):
 * the open offer (a draft, sent to the customer, waiting for the manager, or returned with the
 * manager's note), or the approved contract until its case starts, each with what to do next.
 * Nothing shows without either.
 */
export function ContractCard({ customer }: { customer: number }) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const s = useSalesFormat();
  const { data: offer } = useSuspenseQuery(offerQuery(customer));
  const { data: handoff } = useSuspenseQuery(handoffQuery(customer));
  const [expanded, setExpanded] = useState(false);
  const open = offer.status;
  const approved = !open && handoff.contract !== null && handoff.contract.state !== 'active';
  // The desk says whether the customer agreed in their panel and how they sign; it exists once the
  // offer was sent or submitted.
  const out = open?.state === 'sent' || open?.state === 'submitted';
  const { data: agreement } = useQuery({ ...agreementQuery(customer), enabled: approved || out });
  if (!open && !approved) return null;
  // The seller (or the manager) picks the way the customer signs while the contract is out or approved.
  const signing =
    (approved || out) &&
    agreement &&
    (agreement.you === 'seller' || agreement.you === 'manager') &&
    agreement.signing?.options.length
      ? agreement.signing
      : null;
  const left =
    approved && handoff.contract
      ? leftOf(
          handoff.contract,
          handoff.contract.steps?.agreed ?? (agreement ? agreedBy(agreement, 'customer') : null),
        )
      : [];
  const next = left.find((row) => !row.done);

  const state: CardState = !open
    ? 'approved'
    : open.state === 'submitted' && open.sent_at
      ? 'shared'
      : open.state;
  const base = customerPath(customer);
  const edit = `${base}/offer`;
  const preview = `${base}/offer?step=4`;
  const [main, second]: [[Act, string], [Act, string]] =
    state === 'approved'
      ? [
          ['print', `${base}/contract`],
          ['scan', `${base}/apply`],
        ]
      : state === 'submitted'
        ? [
            ['preview', preview],
            ['edit', edit],
          ]
        : [
            [
              state === 'returned'
                ? 'fix'
                : state === 'sent' || state === 'shared'
                  ? 'edit'
                  : 'continue',
              edit,
            ],
            ['preview', preview],
          ];
  const way = WAY[state];

  return (
    <SectionCard
      id="contract-card"
      variant="panel"
      size="lg"
      title={open ? t('contractCard.title', { name: open.name }) : t('contractCard.approvedTitle')}
      end={
        <Chip tone={TONE[state]} small>
          {t(`contractCard.state.${state}`)}
        </Chip>
      }
    >
      {/* One line: what happens next. The way and the full text open on demand. */}
      <p className="m-0 text-[15px] leading-7 text-text-2">
        {next ? t(`contractCard.next.${next.key}`) : t(`contractCard.short.${state}`)}
      </p>
      {open?.state === 'returned' && offer.comment && (
        <Notice tone="error">
          <b>
            {open.reviewer
              ? t('contractCard.comment', { name: open.reviewer })
              : t('contractCard.commentNoName')}
          </b>{' '}
          {offer.comment}
        </Notice>
      )}
      {approved ? (
        <ul aria-label={t('contractCard.left')} className="m-0 flex list-none flex-wrap gap-2 p-0">
          {left.map((row) => (
            <li key={row.key}>
              <Chip tone={row.done ? 'good' : row === next ? 'warn' : 'neutral'} small>
                {row.done && <Icon name="check" size={14} />}
                {t(`contractCard.leftStep.${row.key}`)}
                <span className="sr-only">
                  {' '}
                  {t(row.done ? 'contractCard.done' : 'contractCard.waiting')}
                </span>
              </Chip>
            </li>
          ))}
        </ul>
      ) : (
        <StepBar
          label={t('contractCard.steps')}
          steps={way.steps.map((key) => ({ key, label: t(`contractCard.${key}`) }))}
          current={way.current}
          tone="plum"
        />
      )}
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls="contract-card-more"
        onClick={() => setExpanded((value) => !value)}
        className="flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold text-primary-text hover:underline"
      >
        {t(expanded ? 'contractCard.less' : 'contractCard.more')}
        <Icon name={expanded ? 'collapse' : 'expand'} size={16} />
      </button>
      {expanded && (
        <div id="contract-card-more" className="flex flex-col gap-3">
          <p className="m-0 text-sm leading-7 text-text-2">{t(`contractCard.text.${state}`)}</p>
          {approved && (
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {left.map((row) => (
                <li key={row.key} className="flex items-start gap-2.5 text-sm">
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex size-5 flex-none items-center justify-center rounded-full ${row.done ? 'bg-good-tint text-good' : 'bg-neutral-tint text-neutral'}`}
                  >
                    {row.done && <Icon name="check" size={12} />}
                  </span>
                  <span className="flex flex-col">
                    <span className="font-semibold">{t(`contractCard.leftStep.${row.key}`)}</span>
                    <span className="text-text-2">
                      {row.detail
                        ? t(`contractCard.pay.${row.detail}`)
                        : t(`contractCard.leftText.${row.key}.${row.done ? 'done' : 'waiting'}`)}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
      {signing && <SellerSigning signing={signing} customer={customer} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Link to={main[1]} className={buttonClass('primary')}>
            {t(`contractCard.act.${main[0]}`)}
          </Link>
          <Link to={second[1]} className={buttonClass('outline')}>
            {t(`contractCard.act.${second[0]}`)}
          </Link>
        </div>
        {open && (
          <span className="text-sm text-text-2">
            {t('contractCard.amount')}:{' '}
            <b className="text-text tabular-nums">
              {open.amount ? s.exact(open.amount, open.currency ?? 'IRT') : t('contractCard.free')}
            </b>{' '}
            · {f.timeAgo(open.updated_at)}
          </span>
        )}
      </div>
    </SectionCard>
  );
}
