import { useSuspenseQuery } from '@tanstack/react-query';
import { useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { GuestHeading } from '@/components/applicant/guest/GuestHeading';
import { Chip } from '@/components/ui/Chip';
import { DiffText } from '@/components/ui/DiffText';
import { Icon } from '@/components/ui/Icon';
import { Logo } from '@/components/ui/Logo';
import type { Agreement, AgreementParty } from '@/lib/agreement/api';
import { keyOf, useClauseLabel, useClauseNames } from '@/lib/contractText';
import { useFormat } from '@/lib/i18n/useFormat';
import { useBrowserChrome } from '@/lib/theme/useBrowserChrome';
import { offerAgreementQuery } from '../../api';
import { DeskActions } from './DeskActions';
import { DetailsSection, type DetailsHandle } from './Details';
import { InstalmentsSection } from './Instalments';
import { SigningSection, type SigningHandle } from './Signing';
import { HeroSeals, SideSeals } from './Seals';
import {
  articlesOf,
  changesSincePrevious,
  deskStage,
  detailsOpen,
  nextStep,
  sealsOf,
  type DeskStage,
  type NextStep,
  type PrepaymentState,
  type Seal,
} from './deskState';

/**
 * The phone's sticky bar for the contract's next step: frosted, at the foot of the screen (the
 * panel's tabs step aside while the contract waits, `data-contract-focus`).
 */
export const FOCUS_BAR =
  'fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-20 mx-auto flex max-w-lg flex-col gap-1.5 rounded-[30px] glass-bar p-2 lg:hidden print:hidden';

/**
 * The page's ground while the contract waits: the login page's soft light (bg-auth), fixed behind
 * the whole screen, the browser's bars in its edge colour.
 */
export function ContractGround() {
  useBrowserChrome('--auth-edge');
  return <span aria-hidden="true" className="pointer-events-none fixed inset-0 -z-1 bg-auth" />;
}

/**
 * State 2 of the contract tab, «قرارداد روی میز» (canvas «قرارداد روی میز (حالت ۲)»): the offer
 * the seller sent, on the table until every party agrees (S62), and after that until the case
 * starts. It sits on the login page's light ground: the intro says where it stands and the total,
 * then the terms, the customer's details (open until the contract is signed), the plan, the
 * clauses written for them, their questions, the whole contract and the signing. The one next step
 * (complete the details, agree, sign, pay the first instalment) and «سؤال دارم» sit in the side
 * card on wide screens; on phones the panel's tabs step aside, the header (logo, PDF, close) stays
 * fixed on top and the step is a sticky bar at the foot. Renders `fallback` when nothing waits for
 * the customer's agreement; `header` makes it the whole page; `prepayment` and `contractSigned`
 * come from the contract waiting to start, when there is one.
 */
export function OfferDesk({
  fallback = null,
  header = null,
  prepayment = null,
  contractSigned = false,
}: {
  fallback?: ReactNode;
  /** The page's (hidden) heading, when the desk is the whole page. */
  header?: ReactNode;
  prepayment?: PrepaymentState | null;
  contractSigned?: boolean;
}) {
  const { data } = useSuspenseQuery(offerAgreementQuery);
  if (!data) return fallback;
  return (
    <>
      {header}
      <Desk agreement={data} prepayment={prepayment} contractSigned={contractSigned} />
    </>
  );
}

function Desk({
  agreement,
  prepayment,
  contractSigned,
}: {
  agreement: Agreement;
  prepayment: PrepaymentState | null;
  contractSigned: boolean;
}) {
  const { t, i18n } = useTranslation('contract');
  const f = useFormat();
  const stage = deskStage(agreement);
  const seals = sealsOf(agreement, stage);
  const next = nextStep(agreement, prepayment);
  const total = f.number(agreement.parties.length);
  const agreed = agreement.parties.filter((row) => row.agreed_at).length;
  const waiting = agreement.parties.length - agreed;
  const asideTitle = asideTitleOf(next, stage, t, {
    total,
    agreed: f.number(agreed),
    waiting,
    waitingN: f.number(waiting),
  });
  // «تکمیل اطلاعات» saves the form or points at what is missing; «امضای قرارداد» opens the signing.
  const detailsForm = useRef<DetailsHandle>(null);
  const signingRef = useRef<SigningHandle>(null);
  const { details } = agreement;
  const actions = (wide: boolean) => (
    <DeskActions
      agreement={agreement}
      next={next}
      wide={wide}
      onDetails={() => detailsForm.current?.submit()}
      onSign={() => signingRef.current?.start()}
    />
  );

  // Sections are numbered in reading order on every screen; the optional ones only when present.
  const changed = agreement.clauses.some((row) => row.change !== null);
  const asked = agreement.remarks.length > 0;
  const plan = agreement.instalments?.length ? agreement.instalments : null;
  const signing = agreement.signing?.options.length ? agreement.signing : null;
  const order = [
    'summary',
    details && 'details',
    plan && 'plan',
    changed && 'written',
    asked && 'questions',
    'whole',
    signing && 'signing',
  ].filter(Boolean);
  const number = (section: string) =>
    (order.indexOf(section) + 1).toLocaleString(i18n.language, { minimumIntegerDigits: 2 });

  return (
    // data-offer-desk: the panel's header and the case switch step aside (PanelLayout, CaseLayout);
    // data-contract-focus: so do the phone's tabs (BottomTabs).
    <div data-offer-desk data-contract-focus className="flex flex-col gap-9 max-lg:pb-28 lg:gap-12">
      <ContractGround />
      <Hero agreement={agreement} stage={stage} seals={seals} />

      <div className="flex flex-wrap items-start gap-9 lg:gap-12">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-10 lg:gap-12">
          <Summary agreement={agreement} number={number('summary')} />
          {details && (
            <DetailsSection
              details={details}
              number={number('details')}
              editable={detailsOpen(agreement, contractSigned)}
              account={
                agreement.signing
                  ? { email: agreement.signing.email, phone: agreement.signing.phone }
                  : undefined
              }
              handle={detailsForm}
            />
          )}
          {plan && (
            <InstalmentsSection
              instalments={plan}
              currency={agreement.currency ?? null}
              number={number('plan')}
            />
          )}
          {changed && <Written agreement={agreement} number={number('written')} />}
          {asked && <Questions agreement={agreement} number={number('questions')} />}
          <WholeContract agreement={agreement} number={number('whole')} />
          {signing && (
            <SigningSection
              signing={signing}
              address={details?.address ?? ''}
              number={number('signing')}
              handle={signingRef}
            />
          )}
        </div>

        <aside
          aria-label={t('offer.side')}
          className="flex min-w-0 flex-[1_1_340px] flex-col gap-8 max-lg:hidden lg:sticky lg:top-6"
        >
          <div className="flex flex-col gap-5 rounded-[28px] bg-surface/75 p-6 shadow-[0_0_0_1px_var(--hair),0_30px_60px_-44px_rgb(70_30_50/0.35)] backdrop-blur-xl">
            <div className="flex flex-col gap-1">
              <span className="text-caption font-semibold tracking-[1.5px] text-text-2">
                {t('offer.eyebrow', { n: total })}
              </span>
              <h2 className="m-0 font-display text-section font-bold">{asideTitle}</h2>
            </div>
            <SideSeals seals={seals} />
            {actions(true)}
          </div>
        </aside>
      </div>

      <div className={FOCUS_BAR}>{actions(false)}</div>
    </div>
  );
}

/** The side card's title: the next step when one is the customer's, else where the agreement stands. */
function asideTitleOf(
  next: NextStep,
  stage: DeskStage,
  t: ReturnType<typeof useTranslation<'contract'>>['t'],
  n: { total: string; agreed: string; waiting: number; waitingN: string },
) {
  if (next.kind === 'sign') return t('offer.next.signTitle');
  if (next.kind === 'pay' || next.kind === 'paying') return t('offer.next.payTitle');
  if (stage === 'done') return t('offer.titleDone', { n: n.total });
  if (stage === 'mine') return t('offer.mineTitle');
  if (stage === 'turn' && n.waiting === 1) return t('offer.asideTurn', { n: n.agreed });
  return t('offer.asideReading', { n: n.waitingN });
}

/** The roles of the parties (other than the customer) who haven't agreed yet, as one phrase. */
function useWaitingOn(agreement: Agreement) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const roles = agreement.parties
    .filter((row) => !row.agreed_at && row.party !== 'customer')
    .map((row) => t(`offer.party.${row.party as Exclude<AgreementParty, 'customer'>}`));
  return roles.length ? f.list(roles) : '';
}

/**
 * The contract screen's header: the logo home, the PDF and the way out. Phones: a frosted capsule
 * fixed at the top of the screen (the panel's own header steps aside); wide screens: the intro's
 * first row.
 */
export function ContractTopBar({ pdf = true }: { pdf?: boolean }) {
  const { t } = useTranslation('contract');
  return (
    <>
      <div
        aria-hidden="true"
        className="h-[calc(env(safe-area-inset-top)+3.75rem)] lg:hidden print:hidden"
      />
      <div className="flex items-center justify-between gap-3 max-lg:fixed max-lg:inset-x-3 max-lg:top-[calc(env(safe-area-inset-top)+0.5rem)] max-lg:z-30 max-lg:mx-auto max-lg:h-14 max-lg:max-w-lg max-lg:rounded-full max-lg:glass-bar max-lg:ps-4 max-lg:pe-1.5 print:hidden">
        <Link to="/" aria-label={t('offer.home')} className="flex min-h-11 items-center">
          <Logo className="text-[15px] sm:text-xl" />
        </Link>
        <div className="flex items-center gap-1.5">
          {pdf && (
            <Link
              to="/contract/print"
              aria-label={t('offer.pdf')}
              className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-label font-semibold text-text shadow-[inset_0_0_0_1px_var(--line-2)] transition-shadow hover:shadow-[inset_0_0_0_1px_var(--line-3)]"
            >
              <Icon name="download" size={16} />
              <span className="lg:hidden">{t('offer.pdfShort')}</span>
              <span className="max-lg:hidden">{t('offer.pdf')}</span>
            </Link>
          )}
          {/* The panel's header and tabs step aside for the contract: the way out. */}
          <Link
            to="/"
            aria-label={t('offer.close')}
            className="inline-flex size-11 items-center justify-center rounded-full text-text shadow-[inset_0_0_0_1px_var(--line-2)] transition-shadow hover:shadow-[inset_0_0_0_1px_var(--line-3)]"
          >
            <Icon name="close" size={18} />
          </Link>
        </div>
      </div>
    </>
  );
}

function Hero({
  agreement,
  stage,
  seals,
}: {
  agreement: Agreement;
  stage: DeskStage;
  seals: Seal[];
}) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const who = useWaitingOn(agreement);
  const agreed = agreement.parties.filter((row) => row.agreed_at).length;
  const total = agreement.parties.length;
  const amountLine = agreement.lines.find((line) => line.key === 'amount')?.value ?? '';
  // Django writes the amount with its currency's name ("120,000,000 تومان"): the name is the unit.
  const unit = amountLine.replace(/^[\p{Nd},.٬٫\s]+/u, '').trim();

  const title =
    stage === 'done'
      ? t('offer.titleDone', { n: f.number(total) })
      : stage === 'mine'
        ? t('offer.mineTitle')
        : t('offer.title');
  const text =
    stage === 'done'
      ? t('offer.text.done')
      : stage === 'mine'
        ? t('offer.text.mine', { who })
        : stage === 'review'
          ? who
            ? t('offer.text.reviewReading', { who })
            : t('offer.text.review')
          : who
            ? t('offer.text.turnReading', { who })
            : t('offer.text.turn', { n: f.number(agreed) });

  return (
    // The intro on the light ground: words and the total, no panel behind them.
    <section aria-labelledby="offer-title" className="flex flex-col gap-7 lg:gap-12">
      <ContractTopBar />
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-7 lg:pt-6">
        <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-3.5 lg:gap-4">
          <span className="flex items-center gap-3 text-caption font-semibold text-text-2">
            <span aria-hidden="true" className="w-7 border-t border-primary-text/40" />
            <span>{t('offer.version', { n: f.number(agreement.version) })}</span>
            <span aria-hidden="true">·</span>
            <span>{t('offer.live', { done: f.number(agreed), total: f.number(total) })}</span>
          </span>
          <h2
            id="offer-title"
            className="m-0 font-display text-title leading-normal font-bold text-text"
          >
            {title}
          </h2>
          <p className="m-0 max-w-[560px] text-lead leading-8 text-text-2">{text}</p>
        </div>
        <div className="flex flex-col gap-1 lg:items-end">
          <span className="text-label text-text-2">{t('offer.total')}</span>
          <span className="flex items-baseline gap-2">
            <span className="text-display font-extralight tracking-tight text-text tabular-nums">
              {f.number(agreement.amount)}
            </span>
            {unit && <span className="text-small font-semibold text-primary-text">{unit}</span>}
          </span>
        </div>
      </div>
      <div className="lg:hidden">
        <HeroSeals seals={seals} />
      </div>
    </section>
  );
}

function Summary({ agreement, number }: { agreement: Agreement; number: string }) {
  const { t } = useTranslation('contract');
  const lines = agreement.lines.filter((line) => line.key !== 'amount' && line.value);
  return (
    <section aria-labelledby="offer-summary" className="flex flex-col gap-3.5 px-1.5">
      <GuestHeading id="offer-summary" number={number}>
        {t('offer.summary')}
      </GuestHeading>
      <dl className="m-0 grid grid-cols-2 gap-x-[18px] gap-y-4 lg:grid-cols-3">
        {lines.map((line) => (
          <div key={line.key} className="flex min-w-0 flex-col gap-1">
            <dt className="text-caption text-text-2">
              {t(`offer.line.${line.key}` as 'offer.line.services', { defaultValue: line.key })}
            </dt>
            <dd className="m-0 text-small font-semibold [overflow-wrap:anywhere]">{line.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** The clauses written for this customer, each against the standard text, on a sheet of paper. */
function Written({ agreement, number }: { agreement: Agreement; number: string }) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const nameOf = useClauseNames(agreement.clauses);
  const changed = agreement.clauses.filter((row) => row.change !== null);
  const since = changesSincePrevious(agreement);

  return (
    <section aria-labelledby="offer-mine" className="flex flex-col gap-3.5 px-1.5">
      <GuestHeading id="offer-mine" number={number}>
        {t('offer.mine')}
      </GuestHeading>
      <p className="m-0 text-small leading-8 text-text-2">
        {changed.length
          ? t('offer.mineCount', { n: f.number(changed.length) })
          : t('offer.standard')}
      </p>
      {changed.length > 0 && (
        <>
          <div className="rounded-[20px] bg-academy-paper p-1.5 shadow-[0_18px_40px_-28px_rgb(70_30_50/0.35),0_0_0_0.8px_var(--academy-rim)] lg:rounded-[24px] lg:p-2">
            <ul className="m-0 list-none rounded-[15px] px-4 py-1 shadow-[inset_0_0_0_0.8px_var(--academy-rim)] lg:rounded-[18px] lg:px-7 lg:py-1.5">
              {changed.map((row) => (
                <li
                  key={keyOf(row)}
                  className="flex flex-col gap-1.5 border-dashed border-academy-rim py-3.5 not-first:border-t lg:flex-row lg:items-start lg:gap-6 lg:py-5"
                >
                  <div className="flex items-center justify-between gap-2 lg:w-[170px] lg:flex-none lg:flex-col lg:items-start">
                    <span className="text-small font-bold">{nameOf(row) || row.title}</span>
                    <Chip tone="good" small>
                      {t(`offer.change.${row.change ?? 'changed'}`)}
                    </Chip>
                  </div>
                  <p className="m-0 flex-1 text-body leading-9 whitespace-pre-line">
                    {row.change === 'changed' && row.base_text ? (
                      <DiffText
                        before={row.base_text}
                        after={row.text}
                        addedLabel={t('offer.added')}
                        removedLabel={t('offer.removed')}
                      />
                    ) : row.change === 'removed' ? (
                      <del className="rounded bg-danger-tint px-0.5 text-danger">{row.text}</del>
                    ) : (
                      <ins className="rounded bg-good-tint px-0.5 text-good no-underline">
                        {row.text}
                      </ins>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-1 text-caption text-text-2">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="size-2.5 rounded-[3px] bg-good-tint shadow-[inset_0_0_0_1px_var(--good)]"
              />
              {t('offer.legendAdded')}
              <span
                aria-hidden="true"
                className="ms-2 size-2.5 rounded-[3px] bg-danger-tint shadow-[inset_0_0_0_1px_var(--danger)]"
              />
              {t('offer.legendRemoved')}
            </span>
            {since > 0 && (
              <span>
                {t('offer.sincePrevious', {
                  n: f.number(since),
                  v: f.number(agreement.version - 1),
                })}
              </span>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function Questions({ agreement, number }: { agreement: Agreement; number: string }) {
  const { t } = useTranslation('contract');
  const nameOf = useClauseNames(agreement.clauses);
  return (
    <section aria-labelledby="offer-questions" className="flex flex-col gap-3.5 px-1.5">
      <GuestHeading id="offer-questions" number={number}>
        {t('offer.questions')}
      </GuestHeading>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {agreement.remarks.map((remark) => (
          <li
            key={remark.id}
            className="flex flex-col gap-2 rounded-2xl bg-surface/80 p-4 shadow-[0_0_0_1px_var(--hair)]"
          >
            {remark.clause && (
              <span className="text-caption font-semibold text-text-2">
                {nameOf(remark.clause)}
              </span>
            )}
            <p className="m-0 text-small leading-7 whitespace-pre-line">{remark.text}</p>
            {remark.answer ? (
              <p className="m-0 rounded-xl bg-canvas p-3 text-small leading-7 whitespace-pre-line">
                <span className="font-semibold">{t('offer.answer')}: </span>
                {remark.answer}
              </p>
            ) : (
              <span className="text-caption text-warn">{t('offer.waiting')}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The whole contract by article: each opens to its text and its clauses; a dot marks what is yours. */
function WholeContract({ agreement, number }: { agreement: Agreement; number: string }) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const label = useClauseLabel();
  const groups = articlesOf(agreement.clauses);
  const articles = groups.filter((group) => group.article).length;

  return (
    <section aria-labelledby="offer-all" className="flex flex-col px-1.5">
      <div className="flex items-baseline gap-3 pb-1.5">
        <div className="min-w-0 flex-1">
          <GuestHeading id="offer-all" number={number}>
            {t('offer.all')}
          </GuestHeading>
        </div>
        <span className="text-caption text-text-2">
          {t('offer.articles', { n: f.number(articles) })}
        </span>
      </div>
      <div className="grid items-start lg:grid-cols-2 lg:gap-x-7">
        {groups.map((group, index) => (
          <details
            key={group.article ? keyOf(group.article) : `before-${String(index)}`}
            className="group border-b border-hair"
          >
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
              <span className="w-14 flex-none text-caption font-semibold text-academy-bronze">
                {group.number ? label(group.number) : ''}
              </span>
              <span className="flex-1 text-small">
                {group.article?.title || (group.article ? '' : t('offer.preamble'))}
              </span>
              {group.mine && (
                <span className="size-[7px] flex-none rounded-full bg-good">
                  <span className="sr-only">{t('offer.yours')}</span>
                </span>
              )}
              <Icon
                name="chevronDown"
                size={14}
                className="flex-none text-academy-bronze transition-transform group-open:rotate-180"
              />
            </summary>
            <div className="flex flex-col gap-2.5 pb-4">
              {group.article?.text && (
                <p className="m-0 text-small leading-7 whitespace-pre-line text-text-2">
                  {group.article.text}
                </p>
              )}
              {group.rows.map(({ clause, number: at }) => (
                <p key={keyOf(clause)} className="m-0 text-small leading-7 whitespace-pre-line">
                  <span className="font-semibold">{label(at)}: </span>
                  <span className="text-text-2">{clause.text}</span>
                </p>
              ))}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
