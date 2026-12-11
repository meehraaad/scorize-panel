import { useSuspenseQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { GuestHeading } from '@/components/applicant/guest/GuestHeading';
import { Chip } from '@/components/ui/Chip';
import { DiffText } from '@/components/ui/DiffText';
import { Icon, type IconName } from '@/components/ui/Icon';
import { PageStack } from '@/components/ui/PageColumns';
import type { Agreement, AgreementParty } from '@/lib/agreement/api';
import { keyOf, useClauseLabel, useClauseNames } from '@/lib/contractText';
import { useFormat } from '@/lib/i18n/useFormat';
import { offerAgreementQuery } from '../../api';
import { DeskActions } from './DeskActions';
import { DetailsDialog, DetailsSection } from './Details';
import { InstalmentsSection } from './Instalments';
import { SigningSection } from './Signing';
import { HeroSeals, SideSeals } from './Seals';
import {
  articlesOf,
  changesSincePrevious,
  deskStage,
  sealsOf,
  type DeskStage,
  type Seal,
} from './deskState';

/** The glass bar pinned above the phone's tabs (as the guest page's action bar). */
const BAR =
  'fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-20 mx-auto flex max-w-lg flex-col gap-1.5 rounded-[28px] glass-bar p-2 lg:hidden print:hidden';

const PROMISES = [
  { key: 'same', icon: 'fileCheck' },
  { key: 'version', icon: 'retry' },
  { key: 'answer', icon: 'chat' },
] as const satisfies readonly { key: string; icon: IconName }[];

const STEPS = ['agree', 'sign', 'pay', 'start'] as const;

/**
 * State 2 of the contract tab, «قرارداد روی میز» (canvas «قرارداد روی میز (حالت ۲)», boards
 * «موبایل» and «دسکتاپ»): the offer the seller sent, on the table until every party agrees (S62).
 * The dark hero says where it stands (who agreed, who is still reading, whose turn it is), then the
 * terms, the clauses written for this customer against the standard text, the whole contract by
 * article, their questions, what we promise at this step and what comes after agreeing. The one
 * action (agree, ask, or locked until a question is answered) sits in the side card on wide
 * screens and in a bar above the tabs on phones (`pinned`), or under the hero when the page goes
 * on below it (an approved contract waiting for its prepayment). Renders `fallback` when nothing
 * waits for the customer's agreement; `header` makes it the whole page.
 */
export function OfferDesk({
  pinned = false,
  fallback = null,
  header,
}: {
  pinned?: boolean;
  fallback?: ReactNode;
  /** The page's header, when the desk is the whole page. */
  header?: ReactNode;
}) {
  const { data } = useSuspenseQuery(offerAgreementQuery);
  if (!data) return fallback;
  if (!header) return <Desk agreement={data} pinned={pinned} />;
  return (
    <PageStack spacing="wide">
      {header}
      <Desk agreement={data} pinned={pinned} />
    </PageStack>
  );
}

function Desk({ agreement, pinned }: { agreement: Agreement; pinned: boolean }) {
  const { t, i18n } = useTranslation('contract');
  const f = useFormat();
  const stage = deskStage(agreement);
  const seals = sealsOf(agreement, stage);
  const total = f.number(agreement.parties.length);
  const agreed = agreement.parties.filter((row) => row.agreed_at).length;
  const waiting = agreement.parties.length - agreed;
  const asideTitle =
    stage === 'done'
      ? t('offer.titleDone', { n: total })
      : stage === 'mine'
        ? t('offer.mineTitle')
        : stage === 'turn' && waiting === 1
          ? t('offer.asideTurn', { n: f.number(agreed) })
          : t('offer.asideReading', { n: f.number(waiting) });
  const [editing, setEditing] = useState(false);
  const { details } = agreement;
  const actions = (wide: boolean) => (
    <DeskActions
      agreement={agreement}
      stage={stage}
      wide={wide}
      onDetails={() => setEditing(true)}
    />
  );

  // Sections are numbered in reading order on every screen; the optional ones only when present.
  const asked = agreement.remarks.length > 0;
  const plan = agreement.instalments?.length ? agreement.instalments : null;
  const signing = agreement.signing?.options.length ? agreement.signing : null;
  const order = [
    'summary',
    details && 'details',
    plan && 'plan',
    signing && 'signing',
    'written',
    asked && 'questions',
    'whole',
    'promises',
    'after',
  ].filter(Boolean);
  const number = (section: string) =>
    (order.indexOf(section) + 1).toLocaleString(i18n.language, { minimumIntegerDigits: 2 });

  return (
    <div className={`flex flex-col gap-7 lg:gap-10 ${pinned ? 'max-lg:pb-40' : ''}`}>
      <Hero agreement={agreement} stage={stage} seals={seals} />
      {!pinned && <div className="flex flex-col gap-1.5 lg:hidden">{actions(false)}</div>}

      <div className="flex flex-wrap items-start gap-7 lg:gap-10">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-8 lg:gap-10">
          <Summary agreement={agreement} number={number('summary')} />
          {details && (
            <DetailsSection
              details={details}
              number={number('details')}
              editable={stage !== 'mine' && stage !== 'done'}
              onEdit={() => setEditing(true)}
            />
          )}
          {plan && (
            <InstalmentsSection
              instalments={plan}
              currency={agreement.currency ?? null}
              number={number('plan')}
            />
          )}
          {signing && (
            <SigningSection
              signing={signing}
              address={details?.address ?? ''}
              number={number('signing')}
            />
          )}
          <Written agreement={agreement} number={number('written')} />
          {asked && <Questions agreement={agreement} number={number('questions')} />}
          <WholeContract agreement={agreement} number={number('whole')} />
        </div>

        <aside
          aria-label={t('offer.side')}
          className="flex min-w-0 flex-[1_1_340px] flex-col gap-8 lg:sticky lg:top-6"
        >
          <div className="flex flex-col gap-5 rounded-[28px] bg-surface p-6 shadow-[0_0_0_0.8px_var(--academy-rim),0_30px_60px_-40px_rgb(70_30_50/0.45)] max-lg:hidden">
            <div className="flex flex-col gap-1">
              <span className="text-caption tracking-[2px] text-academy-bronze">
                {t('offer.eyebrow', { n: total })}
              </span>
              <h2 className="m-0 text-section font-bold">{asideTitle}</h2>
            </div>
            <SideSeals seals={seals} />
            {actions(true)}
          </div>
          <Promises version={agreement.version} number={number('promises')} />
          <After stage={stage} number={number('after')} />
        </aside>
      </div>

      {pinned && <div className={BAR}>{actions(false)}</div>}
      {details && (
        <DetailsDialog details={details} open={editing} onClose={() => setEditing(false)} />
      )}
    </div>
  );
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
          : stage === 'details'
            ? t('offer.text.details')
            : who
              ? t('offer.text.turnReading', { who })
              : t('offer.text.turn', { n: f.number(agreed) });

  return (
    <section
      aria-labelledby="offer-title"
      className="flex flex-col gap-[22px] rounded-[28px] px-[22px] pt-6 pb-[26px] text-on-hero shadow-luxe bg-luxe lg:rounded-[32px] lg:px-11 lg:py-10"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-7 gap-y-[22px]">
        <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-3.5">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex h-7 items-center rounded-full px-3 text-label font-semibold text-luxe-gold-light shadow-[inset_0_0_0_0.8px_var(--luxe-rim)]">
              {t('offer.version', { n: f.number(agreement.version) })}
              <span className="max-lg:hidden">
                {' · '}
                {t('offer.live', { done: f.number(agreed), total: f.number(total) })}
              </span>
            </span>
            <span className="text-caption text-on-luxe-2 lg:hidden">
              {t('offer.live', { done: f.number(agreed), total: f.number(total) })}
            </span>
          </div>
          <h2 id="offer-title" className="m-0 font-display text-title leading-normal font-bold">
            {title}
          </h2>
          <p className="m-0 text-lead leading-8 text-on-luxe-2">{text}</p>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-label text-on-luxe-2 max-lg:hidden">{t('offer.total')}</span>
          <span className="flex items-baseline gap-2">
            <span className="text-display font-light tracking-tight tabular-nums lg:font-extralight">
              {f.number(agreement.amount)}
            </span>
            {unit && <span className="text-small text-luxe-gold-light">{unit}</span>}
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
          <li key={remark.id} className="flex flex-col gap-2 rounded-2xl bg-surface p-4">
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

function Promises({ version, number }: { version: number; number: string }) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  return (
    <section aria-labelledby="offer-promises" className="flex flex-col gap-1 px-1.5">
      <div className="pb-1.5">
        <GuestHeading id="offer-promises" number={number}>
          {t('offer.promises')}
        </GuestHeading>
      </div>
      <ul className="m-0 list-none p-0">
        {PROMISES.map(({ key, icon }) => (
          <li key={key} className="flex gap-3.5 border-b border-hair py-3">
            <span
              aria-hidden="true"
              className="flex size-[34px] flex-none items-center justify-center rounded-full text-academy-bronze shadow-[inset_0_0_0_0.8px_var(--academy-rim)]"
            >
              <Icon name={icon} size={16} />
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-small font-bold">{t(`offer.promise.${key}.title`)}</span>
              <span className="text-label leading-7 text-text-2">
                {t(`offer.promise.${key}.text`, {
                  n: f.number(version),
                  next: f.number(version + 1),
                })}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function After({ stage, number }: { stage: DeskStage; number: string }) {
  const { t } = useTranslation('contract');
  const at = stage === 'done' ? 1 : 0;
  return (
    <section aria-labelledby="offer-next" className="flex flex-col gap-4 px-1.5">
      <GuestHeading id="offer-next" number={number}>
        {t('offer.next')}
      </GuestHeading>
      <div className="relative">
        <span
          aria-hidden="true"
          className="absolute inset-x-[10%] top-[5px] border-t border-hair lg:hidden"
        />
        <ol className="relative m-0 grid list-none grid-cols-4 p-0 lg:grid-cols-1 lg:gap-3.5">
          {STEPS.map((key, index) => (
            <li
              key={key}
              aria-current={index === at ? 'step' : undefined}
              className="flex flex-col items-center gap-2 text-center lg:flex-row lg:gap-3 lg:text-start"
            >
              <span
                aria-hidden="true"
                className={`size-[11px] flex-none rounded-full ${
                  index < at
                    ? 'bg-luxe-gold'
                    : index === at
                      ? 'bg-primary shadow-[0_0_0_5px_var(--tint)]'
                      : 'border border-text-3 bg-canvas'
                }`}
              />
              <span
                className={`text-label ${index === at ? 'font-bold text-primary-text' : 'font-medium'}`}
              >
                {t(`offer.step.${key}.name`)}
              </span>
              <span className="text-caption leading-6 text-text-2 lg:ms-auto">
                {key === 'agree' && stage === 'done'
                  ? t('offer.step.agree.done')
                  : t(`offer.step.${key}.hint`)}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
